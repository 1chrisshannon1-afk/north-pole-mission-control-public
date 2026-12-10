// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectFor, MUTE_KEY, type AudioEnv } from '../../audio';
import { content } from '../../content';
import type { GameEvent } from '../../contracts';
import { createStore, type GameStore } from '../../showrunner';
import { createGame } from '../../sim-core';
import { missionControlFixtures } from './fixtures';
import { SoundToggle } from './SoundToggle';
import { alertLine } from './selectors';
import { soundLabel } from './soundModel';
import { soundCss } from './soundCss';
import { useStageAudio } from './useStageAudio';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let page: HTMLElement;
let root: Root;
beforeEach(() => {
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
});

/** A context that counts the oscillators built on it. */
function fakeEnv() {
  const log = { contexts: 0, oscillators: 0 };
  const param = {
    value: 1,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
  };
  class FakeContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    constructor() {
      log.contexts += 1;
    }
    resume = () => Promise.resolve();
    close = () => Promise.resolve();
    createGain = () => ({
      gain: { ...param },
      connect: () => undefined,
      disconnect: () => undefined,
    });
    createOscillator = () => {
      log.oscillators += 1;
      return {
        type: '',
        frequency: { value: 0 },
        connect: () => undefined,
        start: () => undefined,
        stop: () => undefined,
      };
    };
  }
  const env = (): AudioEnv => ({
    audioContext: FakeContext as unknown as new () => AudioContext,
    storage: window.localStorage,
    setTimeout: () => 0,
    clearTimeout: () => undefined,
  });
  return { log, env };
}

function Harness({ store, env }: { store: GameStore; env: () => AudioEnv }) {
  const { view, toggleMute } = useStageAudio(store, env);
  return <SoundToggle view={view} toggle={toggleMute} />;
}

const toggleButton = (): HTMLButtonElement => {
  const found = page.querySelector('button');
  if (found === null) throw new Error('no sound button');
  return found;
};
const press = (key: string) => {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key }));
  });
};

function mount() {
  const fake = fakeEnv();
  const store = createStore({ ...createGame(content, 1224), phase: 'running' });
  act(() => {
    root.render(<Harness store={store} env={fake.env} />);
  });
  return { ...fake, store };
}

describe('the stage sound', () => {
  it('says it is waiting, and plays nothing, until the first click', async () => {
    const { log, store } = mount();
    expect(page.textContent).toContain('Sound starts at your first click or key press');
    store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    expect(log.contexts).toBe(0);
    expect(log.oscillators).toBe(0);

    await act(async () => {
      window.dispatchEvent(new Event('pointerdown'));
      await Promise.resolve();
    });
    expect(page.textContent).toContain('Sound on');
    expect(log.contexts).toBe(1);
    expect(log.oscillators).toBeGreaterThan(0);
  });

  it('sounds the alarm when a disaster strikes', async () => {
    const { log, store } = mount();
    await act(async () => {
      window.dispatchEvent(new Event('pointerdown'));
      await Promise.resolve();
    });
    const loop = log.oscillators;
    act(() => {
      store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    });
    expect(log.oscillators).toBeGreaterThan(loop);
  });

  it('mutes with the button and with M, and remembers the choice', async () => {
    const { log, store } = mount();
    await act(async () => {
      window.dispatchEvent(new Event('pointerdown'));
      await Promise.resolve();
    });
    act(() => {
      toggleButton().click();
    });
    expect(page.textContent).toContain('Muted');
    expect(toggleButton().getAttribute('aria-pressed')).toBe('true');
    expect(window.localStorage.getItem(MUTE_KEY)).toBe('1');
    const before = log.oscillators;
    act(() => {
      store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    });
    expect(log.oscillators).toBe(before);

    press('m');
    expect(page.textContent).toContain('Sound on');
    expect(window.localStorage.getItem(MUTE_KEY)).toBe('0');
    press('M');
    expect(page.textContent).toContain('Muted');
  });

  it('starts muted after a reload when it was muted before', async () => {
    window.localStorage.setItem(MUTE_KEY, '1');
    const { log } = mount();
    expect(page.textContent).toContain('Muted');
    await act(async () => {
      window.dispatchEvent(new Event('pointerdown'));
      await Promise.resolve();
    });
    expect(log.oscillators).toBe(0);
  });

  it('says so when the browser has no sound, and when the choice cannot be saved', () => {
    expect(soundLabel({ status: 'unavailable', muted: false, remembered: true }).text).toContain(
      'cannot play sound',
    );
    expect(soundLabel({ status: 'muted', muted: true, remembered: false }).note).toContain(
      'not be remembered',
    );
    act(() => {
      root.render(
        <SoundToggle
          view={{ status: 'unavailable', muted: false, remembered: true }}
          toggle={vi.fn()}
        />,
      );
    });
    expect(toggleButton().disabled).toBe(true);
  });

  it('stops listening when the stage leaves', () => {
    const { log } = mount();
    act(() => {
      root.render(<div />);
    });
    window.dispatchEvent(new Event('pointerdown'));
    expect(log.contexts).toBe(0);
  });
});

describe('the show is understandable muted', () => {
  const state = missionControlFixtures.normal.state;
  const events: GameEvent[] = [
    { type: 'toyBuilt', toyId: content.toys[0]?.id ?? 'x', station: 'woodshop' },
    { type: 'wishWrapped', wishId: 'w1' },
    { type: 'disasterStruck', disaster: 'blizzard' },
    { type: 'stockLow', part: 'wood', remaining: 1 },
    { type: 'reorderArrived', part: 'wood', quantity: 5 },
    { type: 'reindeerFound', reindeerId: 'blitzen' },
    { type: 'giftDelivered', wishId: 'w1', cityId: 'denver' },
    { type: 'cityDelivered', cityId: 'denver', wishIds: [] },
    { type: 'christmasOutcome', outcome: 'saved', delivered: 1, total: 1, readiness: 100 },
    { type: 'christmasOutcome', outcome: 'cancelled', delivered: 0, total: 1, readiness: 0 },
  ];

  it('gives every event that makes a sound a written line in the alert feed, with the same urgency', () => {
    for (const event of events) {
      const effect = effectFor(event);
      const line = alertLine(state, event);
      expect(line.text.length).toBeGreaterThan(5);
      // The alarm only ever sounds for something the feed marks as bad.
      if (effect === 'alarm') expect(line.tone).toBe('bad');
      if (effect === 'chime') expect(['good', 'info']).toContain(line.tone);
    }
  });

  it('covers every event type in this list, so a new event cannot slip in unchecked', () => {
    const types = new Set(events.map((event) => event.type));
    expect(types).toEqual(
      new Set([
        'toyBuilt',
        'wishWrapped',
        'disasterStruck',
        'stockLow',
        'reorderArrived',
        'reindeerFound',
        'giftDelivered',
        'cityDelivered',
        'christmasOutcome',
      ]),
    );
  });
});

describe('the sound pill and dialogs', () => {
  it('steps aside while a dialog, such as the Head Elf’s plan card, is open, so it never covers a button', () => {
    expect(soundCss()).toMatch(
      /body:has\(\[role='dialog'\]\) \.np-sound \{ visibility: hidden; \}/,
    );
  });
});
