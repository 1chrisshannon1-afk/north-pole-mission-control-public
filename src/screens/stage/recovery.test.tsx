// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Action } from '../../contracts';
import { content } from '../../content';
import { createShow, startHost, type Host, type Show } from '../../showrunner';
import { forecast, isRejected, tuningValue } from '../../sim-core';
import { MissionControl, NOTE_MS } from './MissionControl';
import { missionControlCss } from './missionControlCss';
import { recoveryControls, refusalText, reorderQuantities, type Dispatch } from './recovery';
import { FORECAST_MS, useLiveScene } from './useLiveScene';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const JOIN = 'https://example.test/join';

const idleClock = { now: () => 0, every: () => () => undefined };
const memoryStorage = () => {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
};

/** A clock a test moves by hand, in the 100 ms frames the show counts in. */
function manualClock() {
  let time = 0;
  let tick: (() => void) | null = null;
  return {
    now: () => time,
    every(_ms: number, fn: () => void) {
      tick = fn;
      return () => {
        tick = null;
      };
    },
    advance(ms: number) {
      for (let spent = 0; spent < ms; spent += 100) {
        time += 100;
        tick?.();
      }
    },
  };
}

describe('the recovery screen', () => {
  let root: Root | null = null;
  let page: HTMLElement;
  let host: Host;
  let sent: Action[];
  let show: Show;
  let showClock: ReturnType<typeof manualClock>;

  beforeEach(() => {
    vi.useFakeTimers();
    page = document.createElement('div');
    document.body.append(page);
    host = startHost({
      // No calm before a round: these tests press CHAOS and expect it to land.
      content: { ...content, tuning: { ...content.tuning, roundCalmSeconds: 0 } },
      seed: 1224,
      storage: memoryStorage(),
      clock: idleClock,
      phase: 'running',
    });
    sent = [];
    showClock = manualClock();
    show = createShow({
      store: host.store,
      shadow: host.shadow,
      clock: showClock,
      remoteKey: 'test-key',
    });
  });
  afterEach(() => {
    show.stop();
    act(() => root?.unmount());
    root = null;
    page.remove();
    host.stop();
    vi.useRealTimers();
  });

  /** The screen on the host's own store; `override` stands in for the dispatch to see what is sent. */
  function mount(override?: Dispatch) {
    const real: Dispatch = (action) => {
      sent.push(action);
      const result = host.store.dispatch(action);
      return isRejected(result) ? result : null;
    };
    function Live() {
      return (
        <MissionControl
          scene={useLiveScene(host.store, host.shadow)}
          joinUrl={JOIN}
          dispatch={override ?? real}
          presenterCanFix
          queueDisaster={(disaster) => show.queueDisaster(disaster)}
        />
      );
    }
    root = createRoot(page);
    act(() => root?.render(<Live />));
  }

  const button = (text: string): HTMLButtonElement => {
    const found = [...page.querySelectorAll('button')].find((b) => b.textContent.includes(text));
    if (found === undefined) throw new Error(`no button "${text}"`);
    return found;
  };
  const click = (el: HTMLElement) => {
    act(() => {
      el.click();
    });
  };
  const pressKey = (key: string, shiftKey = false) => {
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
    });
  };
  const openPanel = () => {
    pressKey('F', true);
  };
  const form = (type: string): HTMLFormElement => {
    const found = page.querySelector<HTMLFormElement>(`form[data-control="${type}"]`);
    if (found === null) throw new Error(`no form ${type}`);
    return found;
  };
  /** Chooses values in a control and presses its button, as a person would. */
  const choose = (type: string, values: Record<string, string> = {}) => {
    const f = form(type);
    for (const [name, value] of Object.entries(values)) {
      const select = f.querySelector<HTMLSelectElement>(`select[name="${name}"]`);
      if (select === null) throw new Error(`no field ${name}`);
      select.value = value;
    }
    click(f.querySelector('button') as HTMLButtonElement);
  };
  const tick = () => {
    act(() => {
      vi.advanceTimersByTime(FORECAST_MS);
    });
  };
  const alert = () =>
    page.querySelector('[role="alert"][data-kit="toast"] .np-toast__body')?.textContent ?? null;
  const toast = () => page.querySelector('.np-toast__body')?.textContent ?? null;
  /** The reorder sizes the panel offers, smallest first. */
  const sizes = () => reorderQuantities(host.store.getState()).map(String);
  /** Orders what the forecast says is short, `times` over, through the panel, while a part is. */
  const fixShortages = (times: number) => {
    for (let n = 0; n < times && forecast(host.store.getState()).readiness < 100; n++) {
      const top = forecast(host.store.getState()).shortfalls[0];
      // What is left once the parts are in is work the clock does, not an order.
      if (top?.kind !== 'part') break;
      choose('reorder', { part: top.part, quantity: sizes().at(-1) ?? '' });
    }
  };

  it('has a control for every recovery action, each of which sends that action', () => {
    mount();
    openPanel();
    const state = host.store.getState();
    const types = recoveryControls(state).map((c) => c.type);
    expect(types).toEqual([
      'assignTeam',
      'cocoaBreak',
      'overtime',
      'reorder',
      'repair',
      'searchParty',
      'nurseTeam',
      'clearFog',
      'prioritize',
    ]);
    for (const type of types) {
      sent.length = 0;
      choose(type);
      expect(
        sent.map((a) => a.type),
        type,
      ).toEqual([type]);
    }
  });

  it('sends the values that were chosen', () => {
    mount();
    openPanel();
    choose('assignTeam', { team: 'jingle', station: 'electronics' });
    const size = sizes()[1] ?? '';
    choose('reorder', { part: 'paint', quantity: size });
    choose('prioritize', { toy: 'drone' });
    expect(sent).toEqual([
      { type: 'assignTeam', teamId: 'jingle', station: 'electronics' },
      { type: 'reorder', part: 'paint', quantity: Number(size) },
      { type: 'prioritize', toyId: 'drone' },
    ]);
    const team = host.store.getState().teams.find((t) => t.id === 'jingle');
    expect(team?.station).toBe('electronics');
  });

  it('shows the reason an action was refused, and says so when one is done', () => {
    mount();
    openPanel();
    choose('repair', { station: 'woodshop' });
    expect(alert()).toBe('Repair a station refused: that station is not broken.');
    choose('searchParty', { reindeer: 'rudolph' });
    expect(alert()).toBe('Search party refused: that reindeer is not missing.');
    choose('nurseTeam', { team: 'jingle' });
    expect(alert()).toBe('Nurse a team refused: no elves of that team are out sick.');
    choose('clearFog');
    expect(alert()).toBe("Change Rudolph's bulb refused: there is no fog to clear.");
    choose('reorder', { part: 'wood', quantity: sizes().at(-1) ?? '' });
    expect(page.querySelector('[data-kit="toast"]')?.textContent).toContain('Reorder parts: done.');
    expect(alert()).toBeNull();
  });

  it('words every refusal, whatever the action', () => {
    for (const reason of [
      'unknownTarget',
      'notAllowedNow',
      'nothingToDo',
      'limitReached',
    ] as const) {
      expect(refusalText('X', 'overtime', { rejected: true, reason })).toMatch(/^X refused: .+\.$/);
    }
  });

  const disasters = () =>
    host.store.getState().log.filter((e) => e.action.type === 'playDisaster').length;

  it('queues a card from the CHAOS button and the show plays it', () => {
    mount();
    expect(host.store.getState().lastDisaster).toBeNull();
    click(button('CHAOS'));
    expect(page.querySelector('[data-kit="toast"]')?.textContent).toMatch(
      /^CHAOS \(.+\): queued\./,
    );
    expect(disasters()).toBe(0);
    act(() => {
      showClock.advance(100);
    });
    expect(disasters()).toBe(1);
    expect(host.store.getState().lastDisaster).not.toBeNull();
    // The screen shows the open round in place of the alarm.
    expect(host.store.getState().round).not.toBeNull();
  });

  it('lands two quick CHAOS presses one at a time, the second once the first round has closed', () => {
    mount();
    click(button('CHAOS'));
    click(button('CHAOS'));
    act(() => {
      showClock.advance(100);
    });
    expect(disasters()).toBe(1);
    expect(host.store.getState().disasterQueue).toHaveLength(1);
    // The first round runs a 3 s takeover, 20 s helping and 6 s too slow, then closes missed.
    act(() => {
      showClock.advance(28_000);
    });
    expect(disasters()).toBe(1);
    act(() => {
      showClock.advance(2_500);
    });
    expect(disasters()).toBe(2);
  });

  it('says so when the queue is full', () => {
    mount();
    const limit = tuningValue(host.store.getState().content, 'disasterQueueLimit');
    for (let n = 0; n <= limit; n++) click(button('CHAOS'));
    expect(alert()).toMatch(/^CHAOS \(.+\) refused: too many disasters are already waiting\.$/);
  });

  it('says why CHAOS did nothing when the show is not running', () => {
    host.store.setPhase('christmasEve');
    mount();
    click(button('CHAOS'));
    expect(alert()).toBe('CHAOS refused: the show is not running.');
    expect(disasters()).toBe(0);
  });

  it('clears its toast after a few seconds, so it never stays over a button', () => {
    mount();
    click(button('CHAOS'));
    expect(toast()).toMatch(/: queued\.$/);
    act(() => {
      vi.advanceTimersByTime(NOTE_MS - 1);
    });
    expect(toast()).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(toast()).toBeNull();
  });

  it('gives the station icon a full line, so the elves beside it stay off the name below', () => {
    expect(missionControlCss()).toMatch(
      /\.np-mc__chip-top \{[^}]*line-height: var\(--np-leading-normal\)/,
    );
  });

  it('moves a team when it is dragged onto a station', () => {
    mount();
    const team = [...page.querySelectorAll<HTMLElement>('.np-mc__team')].find((t) =>
      t.textContent.includes('Jingle'),
    );
    const station = [...page.querySelectorAll<HTMLElement>('.np-mc__station')].find((s) =>
      s.textContent.includes('Electronics'),
    );
    expect(team?.getAttribute('draggable')).toBe('true');
    const data = new Map<string, string>();
    const dataTransfer = {
      setData: (k: string, val: string) => data.set(k, val),
      getData: (k: string) => data.get(k) ?? '',
    };
    const fire = (el: Element | undefined, type: string) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.assign(event, { dataTransfer });
      act(() => {
        el?.dispatchEvent(event);
      });
      return event;
    };
    fire(team, 'dragstart');
    expect(fire(station, 'dragover').defaultPrevented).toBe(true);
    fire(station, 'drop');
    expect(sent).toEqual([{ type: 'assignTeam', teamId: 'jingle', station: 'electronics' }]);
  });

  it('puts every control within keyboard reach, and Escape closes the panel', () => {
    mount();
    const footer = [...page.querySelectorAll('.np-mc__host button')];
    expect(footer.length).toBeGreaterThanOrEqual(2);
    openPanel();
    const panel = page.querySelector('[role="dialog"]') as HTMLElement;
    const controls = [
      ...panel.querySelectorAll<HTMLElement>('button, select, input, a, [tabindex]'),
    ];
    // nine forms: a select or two and a button each (the bulb has no select), plus the close button
    expect(controls.length).toBeGreaterThanOrEqual(9 * 2 - 1);
    // The Head Elf is not built yet: its button says so and cannot be pressed.
    const elf = footer.find((b) => b.textContent.includes('Head Elf')) as HTMLButtonElement;
    expect(elf.disabled).toBe(true);
    expect(elf.textContent).toContain('not yet');
    for (const control of [...footer.filter((b) => b !== elf), ...controls]) {
      expect(['BUTTON', 'SELECT']).toContain(control.tagName);
      expect(control.getAttribute('tabindex')).toBeNull();
      expect((control as HTMLButtonElement).disabled).toBe(false);
    }
    expect(document.activeElement?.tagName).toBe('SELECT');
    act(() => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(page.querySelector('[role="dialog"]')).toBeNull();
    // Focus goes back to the Fix control when it can take it; here the Head Elf is not built, so it cannot.
  });

  it('draws the ghost line from the shadow timeline, below the real reading after a fix', () => {
    host.store.dispatch({ type: 'playDisaster', disaster: 'glitterShortage' });
    mount();
    tick();
    // The ghost's own label shows only during a round; the ring's tick always carries it.
    const ghost = () => {
      const turn = /--np-ghost:\s*([\d.]+)/.exec(
        page
          .querySelector('[role="meter"][aria-label="Christmas Readiness"]')
          ?.getAttribute('style') ?? '',
      )?.[1];
      return turn === undefined ? undefined : String(Math.round(Number(turn) * 100));
    };
    const readiness = () =>
      page
        .querySelector('[role="meter"][aria-label="Christmas Readiness"]')
        ?.getAttribute('aria-valuenow');
    expect(ghost()).toBeDefined();
    expect(ghost()).toBe(readiness());
    openPanel();
    fixShortages(10);
    tick();
    expect(Number(readiness())).toBeGreaterThan(Number(ghost()));
  });

  it('can be played offline from a disaster, by hand, to a saved Christmas', () => {
    mount();
    const readiness = () => forecast(host.store.getState()).readiness;
    const start = readiness();
    expect(start).toBeGreaterThanOrEqual(95);
    act(() => {
      host.store.dispatch({ type: 'playDisaster', disaster: 'glitterShortage' });
    });
    const hurt = readiness();
    expect(hurt).toBeLessThan(start);
    openPanel();
    // Fix what the forecast says is short, one order at a time, through the panel.
    fixShortages(60);
    tick();
    expect(readiness()).toBeGreaterThanOrEqual(90);
    expect(readiness()).toBeGreaterThan(hurt);
    expect(
      page
        .querySelector('[role="meter"][aria-label="Christmas Readiness"]')
        ?.getAttribute('aria-valuenow'),
    ).toBe(String(Math.round(readiness())));
    const turn = /--np-ghost:\s*([\d.]+)/.exec(
      page
        .querySelector('[role="meter"][aria-label="Christmas Readiness"]')
        ?.getAttribute('style') ?? '',
    )?.[1];
    const ghost = Math.round(Number(turn) * 100);
    expect(ghost).toBeLessThan(100);
    click(button('Close'));

    // The clock waits at Christmas Eve for the launch; the remote's jump brings it there.
    expect(page.textContent).not.toContain('LAUNCH THE SLEIGH');
    const jump = {
      id: 'jump',
      uid: 'presenter',
      ts: 0,
      type: 'jumpToChristmasEve',
      key: 'test-key',
      payload: {},
    };
    act(() => {
      expect(show.handle(jump)).toEqual({ status: 'applied' });
    });
    expect(host.store.getState().phase).toBe('christmasEve');
    click(button('LAUNCH THE SLEIGH'));

    const outcome = page.querySelector('[data-outcome]');
    expect(outcome?.getAttribute('data-outcome')).toBe('saved');
    expect(outcome?.textContent).toContain('Christmas is saved');
    expect(outcome?.textContent).toMatch(/\(\d+%\)/);
    expect(host.store.getState().phase).toBe('finale');
    expect(page.textContent).not.toContain('LAUNCH THE SLEIGH');
  });
});
