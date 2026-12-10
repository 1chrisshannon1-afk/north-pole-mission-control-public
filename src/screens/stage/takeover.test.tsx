// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../content';
import type { Command } from '../../contracts';
import { TAKEOVER_MS } from '../../fx';
import { saveCheckpoint } from '../../showrunner';
import { createGame } from '../../sim-core';
import { fakeRoomService } from './fakeRoom';
import { StageScreen } from './StageScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The full-screen takeover, from every way a disaster can start: the stage's CHAOS button, a phone's
// card, the presenter's remote and the Grinch. Each runs the real stage, host and show.

const KEY = 'the-remote-key';
const { first, second } = content.elfNames;
const ELF = `${first[0] ?? ''} ${second[0] ?? ''}`;
const cardFor = (disaster: string) => content.disasters.find((d) => d.id === disaster);

/** A canvas context that accepts every call and draws nothing; happy-dom gives a canvas none. */
const quietContext = new Proxy(
  {},
  { get: () => () => undefined, set: () => true },
) as unknown as CanvasRenderingContext2D;

// Seconds of show time are slow to play through a whole stage, and a loaded CI machine slower.
vi.setConfig({ testTimeout: 30_000 });

let page: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(
    KEY as `${string}-${string}-${string}-${string}-${string}`,
  );
  // Frames at the model's longest step (50 ms) instead of every 16 ms: the same takeover for a third
  // of the drawing, which is what makes seconds of show time cheap here.
  vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) =>
    setTimeout(() => {
      frame(performance.now());
    }, 50),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    clearTimeout(id);
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(quietContext);
  page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  page.remove();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

const takeover = () => page.querySelector('[data-fx="takeover"]');
const said = (part: string) =>
  takeover()?.querySelector(`[data-fx="${part}"]`)?.textContent ?? null;

/**
 * A stage with one phone joined and the show running. `tuning` overrides named numbers of the
 * saved game the stage restores, so a test need not play out the show's own long waits.
 */
async function runningShow(tuning: Record<string, number> = {}) {
  const game = createGame(content, 1224);
  const tuned = {
    ...game.content,
    tuning: { ...game.content.tuning, roundCalmSeconds: 0, ...tuning },
  };
  expect(
    saveCheckpoint(window.localStorage, { ...game, content: tuned, phase: 'running' }),
  ).toBeNull();
  const { service } = fakeRoomService();
  await act(async () => {
    root.render(<StageScreen service={service} />);
    await Promise.resolve();
  });
  const phone = await service.join('ABCD');
  const send = async (type: Command['type'], payload: object = {}, remote = true) => {
    await act(async () => {
      await phone.send({
        id: `c${String(Math.random())}`,
        uid: remote ? 'remote' : 'p1',
        ts: 1,
        type,
        ...(remote ? { key: KEY } : {}),
        payload,
      } as Command);
    });
  };
  await act(async () => {
    await phone.join({ uid: 'p1', elfName: ELF });
  });
  return { send };
}

describe('the takeover, from each disaster source', () => {
  it('shows when the presenter plays a disaster, in the card’s words, with no one named', async () => {
    const { send } = await runningShow();
    expect(takeover()).toBeNull();
    await send('playDisaster', { disaster: 'blizzard' });
    await advance(300);
    expect(takeover()).not.toBeNull();
    expect(said('headline')).toBe('Blizzard!');
    expect(said('line')).toBe(cardFor('blizzard')?.line);
    expect(said('by')).toBeNull();
  });

  it('shows when the stage’s CHAOS button is pressed, with no one named', async () => {
    await runningShow();
    const chaos = [...page.querySelectorAll('button')].find((b) => b.textContent.includes('CHAOS'));
    if (chaos === undefined) throw new Error('no CHAOS button');
    await act(async () => {
      chaos.click();
      await Promise.resolve();
    });
    await advance(300);
    expect(takeover()).not.toBeNull();
    const card = content.disasters.find((d) => `${d.name}!` === said('headline'));
    expect(card).toBeDefined();
    expect(said('line')).toBe(card?.line);
    expect(said('by')).toBeNull();
  });

  it('shows when a phone plays a chaos card, and says whose card it was', async () => {
    const { send } = await runningShow();
    await send('playChaosCard', { card: 0 }, false);
    await advance(300);
    expect(takeover()).not.toBeNull();
    expect(said('by')).toContain(ELF);
    expect(said('by')).toContain('played by');
    const card = content.disasters.find((d) => `${d.name}!` === said('headline'));
    expect(said('line')).toBe(card?.line);
  });

  it('shows when the Grinch plays one after a quiet spell, with no one named', async () => {
    await runningShow({ grinchQuietSeconds: 4 });
    await advance(3_000);
    expect(takeover()).toBeNull();
    await advance(1_500);
    expect(takeover()).not.toBeNull();
    expect(said('headline')).toMatch(/!$/);
    expect(said('by')).toBeNull();
  });
});

describe('the takeover’s timing', () => {
  it('clears by itself after about three seconds', async () => {
    const { send } = await runningShow();
    await send('playDisaster', { disaster: 'blizzard' });
    await advance(300);
    expect(takeover()).not.toBeNull();
    await advance(TAKEOVER_MS - 800);
    expect(takeover()).not.toBeNull();
    await advance(1_000);
    expect(takeover()).toBeNull();
  });

  it('does not let the remote fix a round the room missed: the stage stays on Missed it', async () => {
    const { send } = await runningShow({ roundSeconds: 1, roundTooSlowSeconds: 1 });
    await send('playDisaster', { disaster: 'blizzard' });
    // 3 s of takeover, 1 s to tap, 1 s too slow: then it closes missed.
    await advance(6_000);
    expect(page.textContent).toContain('Missed it');
    await send('fixRound', {});
    await advance(300);
    expect(page.textContent).toContain('Missed it');
    expect(page.textContent).not.toContain('FIXED by the Head Elf');
  }, 20_000);

  it('opens the Head Elf panel on F after a round the room missed, where the plan carries the fix', async () => {
    const { send } = await runningShow({ roundSeconds: 1, roundTooSlowSeconds: 1 });
    await send('playDisaster', { disaster: 'blizzard' });
    await advance(6_000);
    expect(page.textContent).toContain('Missed it');
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
      await Promise.resolve();
    });
    await advance(300);
    expect(page.querySelector('[aria-label="Ask the Head Elf"][role="dialog"]')).not.toBeNull();
  }, 20_000);

  it('queues two disasters that land close together: one at a time, in order, never both', async () => {
    // The round's tap window starts after the takeover, so the second lands only once the first is gone.
    const { send } = await runningShow({ roundSeconds: 1, roundTooSlowSeconds: 1 });
    await send('playDisaster', { disaster: 'blizzard' });
    await send('playDisaster', { disaster: 'elfFlu' });
    await advance(2_000);
    expect(page.querySelectorAll('[data-fx="takeover"]')).toHaveLength(1);
    expect(said('headline')).toBe('Blizzard!');
    await advance(1_500);
    expect(takeover()).toBeNull();
    await advance(2_000);
    expect(page.querySelectorAll('[data-fx="takeover"]')).toHaveLength(1);
    expect(said('headline')).toBe('Elf flu!');
    await advance(TAKEOVER_MS + 100);
    expect(takeover()).toBeNull();
  }, 20_000);
});
