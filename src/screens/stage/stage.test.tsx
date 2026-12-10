// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState } from '../../contracts';
import { content } from '../../content';
import {
  createStore,
  saveCheckpoint,
  startHost,
  WORLD_PLAYER,
  type Clock,
  type Host,
} from '../../showrunner';
import { createGame, forecast, step, tuningValue } from '../../sim-core';
import { fakeRoomService } from './fakeRoom';
import { MissionControl } from './MissionControl';
import { missionControlFixtures } from './fixtures';
import {
  hostNotices,
  NOTICE_LOST_SHOWN_MS,
  NOTICE_MIN_LOST_MS,
  NOTICE_MS,
  useHostNotices,
} from './notices';
import { calendar } from './selectors';
import { StageScreen } from './StageScreen';
import { useLiveScene } from './useLiveScene';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const JOIN = 'https://example.test/join';
const DAY = 24 * 60;
const eveMinute = (state: GameState) =>
  (tuningValue(state.content, 'christmasEveDay') - tuningValue(state.content, 'firstDay')) * DAY;

let page: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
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
  vi.useRealTimers();
});

const button = (text: string): HTMLButtonElement => {
  const found = [...page.querySelectorAll('button')].find((b) => b.textContent.includes(text));
  if (found === undefined) throw new Error(`no button "${text}"`);
  return found;
};

describe('the stage plays the show to the end (Blocker 1)', () => {
  /** A saved game ten minutes short of Christmas Eve, so the stage restores it and reaches the eve at once. */
  function nearTheEve() {
    const start = { ...createGame(content, 1224), phase: 'running' as const };
    const near = step(start, eveMinute(start) - 10).state;
    expect(saveCheckpoint(window.localStorage, near)).toBeNull();
  }

  it('holds the clock at Christmas Eve, offers the launch, and shows the outcome after it', () => {
    nearTheEve();
    act(() => {
      root.render(<StageScreen service={fakeRoomService().service} />);
    });
    expect(page.textContent).not.toContain('LAUNCH THE SLEIGH');
    act(() => {
      vi.advanceTimersByTime(2_000);
    });
    const clock = () => /Dec (\d+) · .*?(\d\d:\d\d)/.exec(page.textContent)?.slice(1, 3);
    expect(clock()?.[0]).toBe('24');
    expect(page.textContent).toContain('0 days to launch');
    expect(page.querySelector('[data-outcome]')).toBeNull();
    const held = clock();

    // A minute of the show later (seven simulated days at the default pace) nothing has moved on.
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(clock()).toEqual(held);

    act(() => {
      button('LAUNCH THE SLEIGH').click();
    });
    // The sleigh flies first: the map has the screen, and the outcome waits for the last city.
    expect(page.querySelector('.np-eve')).not.toBeNull();
    expect(page.querySelector('[data-outcome]')).toBeNull();
    act(() => {
      vi.advanceTimersByTime((content.cities.length + 2) * 1.5 * 1000);
    });
    expect(page.querySelector('.np-eve')).toBeNull();
    const outcome = page.querySelector('[data-outcome]');
    expect(['saved', 'cancelled']).toContain(outcome?.getAttribute('data-outcome'));
    // The finale has the screen now: the outcome's headline, final Readiness and the gifts delivered.
    expect(outcome?.textContent).toMatch(/CHRISTMAS (IS SAVED|CANCELLED)/);
    expect(outcome?.textContent).toMatch(/\d+%Christmas Readiness/);
    expect(outcome?.textContent).toMatch(/gifts delivered[\d,]+/);
    expect(page.textContent).not.toContain('LAUNCH THE SLEIGH');
  });

  it('never counts past Christmas Eve', () => {
    const state = createGame(content, 1);
    expect(calendar({ ...state, minute: eveMinute(state) }).day).toBe(24);
    expect(calendar({ ...state, minute: eveMinute(state) + 3 * DAY }).day).toBe(24);
    expect(calendar({ ...state, minute: eveMinute(state) - 1 }).day).toBe(23);
  });
});

/** A clock a test moves by hand: every interval it was given fires on `tick`. */
function steppedClock() {
  let time = 0;
  const fns: (() => void)[] = [];
  const clock: Clock = {
    now: () => time,
    every(_ms, fn) {
      fns.push(fn);
      return () => {
        fns.splice(fns.indexOf(fn), 1);
      };
    },
  };
  return {
    clock,
    tick(ms: number) {
      time += ms;
      for (const fn of [...fns]) fn();
    },
  };
}

const memory = (failing = false) => {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (failing) throw new Error('The storage is full.');
      items.set(k, v);
    },
    removeItem: (k: string) => void items.delete(k),
    items,
  };
};

describe('the stage says when the game is not in its normal state (Major 3)', () => {
  function Probe({ host }: { host: Host }) {
    return (
      <>
        {useHostNotices(host).map((n) => (
          <p key={n.id} data-notice={n.id}>
            {n.text}
          </p>
        ))}
      </>
    );
  }
  const notice = (id: string) => page.querySelector(`[data-notice="${id}"]`)?.textContent ?? null;

  it('says nothing while all is well', () => {
    const { clock } = steppedClock();
    const host = startHost({ content, seed: 1, storage: memory(), clock, phase: 'running' });
    act(() => {
      root.render(<Probe host={host} />);
    });
    expect(page.textContent).toBe('');
    host.stop();
  });

  it('says a saved game was discarded, and why', () => {
    const storage = memory();
    storage.items.set('npmc.checkpoint', 'not json');
    const { clock } = steppedClock();
    const host = startHost({ content, seed: 1, storage, clock, phase: 'running' });
    act(() => {
      root.render(<Probe host={host} />);
    });
    expect(notice('save-discarded')).toMatch(/new game started.*not valid JSON/);
    host.stop();
  });

  it('says the game is not being saved, when the save fails', () => {
    const stepped = steppedClock();
    const { clock } = stepped;
    const host = startHost({
      content,
      seed: 1,
      storage: memory(true),
      clock,
      phase: 'running',
    });
    act(() => {
      root.render(<Probe host={host} />);
    });
    expect(notice('save-failed')).toBeNull();
    act(() => {
      stepped.tick(1_000);
    });
    expect(notice('save-failed')).toMatch(/not being saved.*The storage is full\./);
    host.stop();
  });

  it('says how much show time a background tab dropped', () => {
    const stepped = steppedClock();
    const { clock } = stepped;
    const host = startHost({ content, seed: 1, storage: memory(), clock, phase: 'running' });
    act(() => {
      root.render(<Probe host={host} />);
    });
    act(() => {
      stepped.tick(11_000);
      vi.advanceTimersByTime(NOTICE_MS);
    });
    expect(notice('time-lost')).toContain('10 s of show time was skipped');
    host.stop();
  });

  it('says nothing about dropped time under a second', () => {
    const stepped = steppedClock();
    const { clock } = stepped;
    const host = startHost({ content, seed: 1, storage: memory(), clock, phase: 'running' });
    expect(hostNotices(host, null, NOTICE_MIN_LOST_MS - 1)).toEqual([]);
    act(() => {
      root.render(<Probe host={host} />);
    });
    act(() => {
      stepped.tick(1_400);
      vi.advanceTimersByTime(NOTICE_MS);
    });
    expect(notice('time-lost')).toBeNull();
    host.stop();
  });

  it('clears the dropped-time warning by itself, and raises it again for new loss', () => {
    const stepped = steppedClock();
    const { clock } = stepped;
    const host = startHost({ content, seed: 1, storage: memory(), clock, phase: 'running' });
    act(() => {
      root.render(<Probe host={host} />);
    });
    act(() => {
      stepped.tick(11_000);
      vi.advanceTimersByTime(NOTICE_MS);
    });
    expect(notice('time-lost')).toContain('10 s of show time was skipped');
    act(() => {
      vi.advanceTimersByTime(NOTICE_LOST_SHOWN_MS);
    });
    expect(notice('time-lost')).toBeNull();
    act(() => {
      stepped.tick(6_000);
      vi.advanceTimersByTime(NOTICE_MS);
    });
    expect(notice('time-lost')).toContain('15 s of show time was skipped');
    host.stop();
  });

  it('draws each notice as an alert on Mission Control, and none when there are none', () => {
    const { clock } = steppedClock();
    const host = startHost({ content, seed: 1, storage: memory(), clock, phase: 'running' });
    const all = hostNotices(
      { ...host, began: { kind: 'discarded', reason: 'Bad.' } },
      'Full.',
      5_000,
    );
    expect(all.map((n) => n.id)).toEqual(['save-discarded', 'save-failed', 'time-lost']);
    const scene = missionControlFixtures.normal;
    act(() => {
      root.render(<MissionControl scene={scene} joinUrl={JOIN} notices={all} />);
    });
    expect(page.querySelectorAll('[data-notice][role="alert"]')).toHaveLength(3);
    act(() => {
      root.render(<MissionControl scene={scene} joinUrl={JOIN} />);
    });
    expect(page.querySelector('[data-notice]')).toBeNull();
    host.stop();
  });
});

describe('Mission Control reads the live game as it changes', () => {
  function mount(store: ReturnType<typeof createStore>) {
    function Live() {
      return <MissionControl scene={useLiveScene(store)} joinUrl={JOIN} />;
    }
    act(() => {
      root.render(<Live />);
    });
  }
  const running = () => ({ ...createGame(content, 1), phase: 'running' as const });

  it('does not list the world’s own stream of wishes as the room’s (Major 7)', () => {
    const store = createStore(running());
    mount(store);
    act(() => {
      store.dispatch({ type: 'addWish', playerId: WORLD_PLAYER, toyId: 'drone', cityId: 'denver' });
      store.dispatch({ type: 'addWish', playerId: 'p1', toyId: 'drone', cityId: 'denver' });
    });
    const onTicker = () =>
      page.querySelectorAll('.np-mc__wishes .np-ticker__lane:not([aria-hidden]) .np-ticker__item');
    expect(onTicker()).toHaveLength(1);
    act(() => {
      store.dispatch({ type: 'addWish', playerId: WORLD_PLAYER, toyId: 'drone', cityId: 'denver' });
    });
    expect(onTicker()).toHaveLength(1);
  });

  it('moves Readiness the moment an action lands, not a second later (Minor 10)', () => {
    const store = createStore(running());
    mount(store);
    const shown = () => page.querySelector('[role="meter"]')?.getAttribute('aria-valuenow');
    act(() => {
      store.dispatch({ type: 'playDisaster', disaster: 'glitterShortage' });
    });
    const hurt = String(Math.round(forecast(store.getState()).readiness));
    act(() => {
      store.dispatch({ type: 'reorder', part: 'paint', quantity: 2000 });
    });
    const now = String(Math.round(forecast(store.getState()).readiness));
    expect(now).not.toBe(hurt);
    expect(shown()).toBe(now);
  });

  it('names the reindeer that is missing (Minor 11)', () => {
    const state = running();
    const hurt: GameState = {
      ...state,
      reindeer: state.reindeer.map((r) => (r.id === 'blitzen' ? { ...r, status: 'missing' } : r)),
    };
    mount(createStore(hurt));
    const name = state.content.reindeer.find((r) => r.id === 'blitzen')?.name ?? '';
    const chip = page.querySelector('[data-chip="reindeer"]');
    expect(chip?.getAttribute('data-tone')).toBe('bad');
    expect(chip?.textContent).toContain(`${name} MISSING`);
    // The story tells it as the headline or, behind a worse problem, on the line under it.
    expect(page.querySelector('.np-mc__story')?.textContent).toContain(`${name} is still missing.`);
  });
});
