// @vitest-environment happy-dom
// The phone against a real room and a real show: what a player sees from the QR code to a delivered
// wish. The host's wiring (commands in, a snapshot out once a second) is done by hand here, as the stage will.
import { StrictMode } from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from './content';
import type { Command } from './contracts';
import { createFeedback, type FeedbackEnv } from './feedback';
import { applyCommandsOnce, createLocalRoomService, type Room } from './room';
import {
  CHAOS_SHOW_MS,
  ENDED_GUARD_MS,
  ENDED_SETTLE_MS,
  FLASH_MS,
  HELP_TAP_GUARD_MS,
  PhoneScreen,
  ROUND_TAKEOVER_MS,
} from './screens/phone';
import { browserClock, createShadow, createShow, createStore, type Show } from './showrunner';
import { createGame } from './sim-core';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** BroadcastChannels in memory. A channel named in `asleep` receives nothing, like a phone with its screen off. */
function hub() {
  const channels = new Map<string, Set<{ onmessage: ((e: { data: unknown }) => void) | null }>>();
  const asleep = new Set<object>();
  const make = (name: string): BroadcastChannel => {
    const self: { onmessage: ((e: { data: unknown }) => void) | null; sleeps?: boolean } = {
      onmessage: null,
    };
    const group = channels.get(name) ?? new Set();
    channels.set(name, group);
    group.add(self);
    return {
      set onmessage(fn: ((e: { data: unknown }) => void) | null) {
        self.onmessage = fn;
      },
      postMessage(data: unknown) {
        const copy = structuredClone(data);
        for (const other of group) {
          if (other === self || asleep.has(other)) continue;
          queueMicrotask(() => other.onmessage?.({ data: copy }));
        }
      },
      close() {
        group.delete(self);
      },
    } as unknown as BroadcastChannel;
  };
  return {
    make,
    sleep: (on: boolean) => {
      for (const group of channels.values())
        for (const ch of group) {
          if (on) asleep.add(ch);
          else asleep.delete(ch);
        }
    },
  };
}

const ROOM = 'ABCD';
const flush = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
/** The sleigh flies city by city: this is how long after the launch it reaches `cityId`, and a moment more. */
const untilPing = (show: Show, cityId: string): number => {
  const flight = show.flight();
  const index = flight?.route.indexOf(cityId) ?? -1;
  return flight === null || index < 0 ? 0 : (index + 1) * flight.msPerCity + 100;
};
/** The round's takeover leaves the screen, then HELP FIX IT's guard passes: only then does a tap count. */
const untilTappable = async () => {
  await tick(ROUND_TAKEOVER_MS + 100);
  await tick(HELP_TAP_GUARD_MS + 100);
};
const tick = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('the phone', () => {
  let root: Root | null = null;
  let page: HTMLElement;
  let store: ReturnType<typeof createStore>;
  let show: Show;
  let host: Room;
  let sleepers: ReturnType<typeof hub>;
  let stopPublishing: () => void;
  let joins: number;
  let joinedNames: string[];

  const text = () => page.querySelector('main')?.textContent ?? '';
  const button = (label: string): HTMLButtonElement => {
    const found = [...page.querySelectorAll('button')].find((b) =>
      b.textContent.trim().includes(label),
    );
    if (found === undefined) throw new Error(`no button "${label}" in: ${text()}`);
    return found;
  };
  const press = async (label: string) => {
    act(() => {
      button(label).click();
    });
    await flush();
  };

  /** The wish flow's steps: Make a wish, a toy, a place, then Send wish. */
  const wish = async (toy: string, place: string) => {
    await press('Make a wish');
    await press(toy);
    await press(place);
    await press('Send wish');
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    localStorage.clear();
    joinedNames = [];
    sleepers = hub();
    const service = createLocalRoomService({ channel: sleepers.make, newRoomId: () => ROOM });
    host = await service.create();
    // The calm before a round is skipped here: these tests play a card at once.
    const tuned = { ...content, tuning: { ...content.tuning, roundCalmSeconds: 0 } };
    const game = { ...createGame(tuned, 7), phase: 'running' as const };
    store = createStore(game);
    const clock = browserClock();
    show = createShow({ store, shadow: createShadow(store, game), clock, remoteKey: 'k' });
    host.onPlayer((player) => {
      joinedNames.push(player.elfName);
      show.join(player);
    });
    applyCommandsOnce(host, (command) => {
      show.handle(command);
    });
    // The host publishes the public snapshot once a second, as the architecture says.
    const publish = () => void host.publish(show.snapshot());
    publish();
    const timer = setInterval(publish, 1000);
    stopPublishing = () => {
      clearInterval(timer);
    };

    joins = 0;
    const counting = {
      ...service,
      join: (id: string) => {
        joins += 1;
        return service.join(id);
      },
    };
    page = document.createElement('div');
    document.body.append(page);
    root = createRoot(page);
    act(() => {
      root?.render(
        <StrictMode>
          <PhoneScreen
            content={content}
            service={counting}
            roomId={ROOM}
            storage={localStorage}
            random={() => 0}
          />
        </StrictMode>,
      );
    });
    await flush();
  });

  afterEach(() => {
    act(() => {
      root?.unmount();
    });
    root = null;
    page.remove();
    stopPublishing();
    show.stop();
    host.close();
    vi.useRealTimers();
  });

  /** Types into the name field the way a keyboard does, so React sees the change. */
  const typeName = (value: string) => {
    const input = page.querySelector('input');
    if (input === null) throw new Error(`no name field in: ${text()}`);
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('offers a generated name in a field the player can keep, change or reroll', async () => {
    expect(page.querySelector('input')?.value).toBe('Jingle Toes');
    expect(text()).toContain('New name');
    // `random` is fixed at 0, so a reroll gives the same name; the button must still work.
    typeName('Sam');
    await press('New name');
    expect(page.querySelector('input')?.value).toBe('Jingle Toes');
  });

  it('keeps the generated name when the player just taps Join', async () => {
    await press('Join');
    await tick(1000);
    expect(text()).toContain('You are Jingle Toes');
    expect(joinedNames).toEqual(['Jingle Toes']);
  });

  it('keeps a name the player typed, tidied, on the screen and on the stage', async () => {
    typeName('  Sam   the Elf ');
    await press('Join');
    await tick(1000);
    expect(text()).toContain('You are Sam the Elf');
    expect(joinedNames).toEqual(['Sam the Elf']);
  });

  it('filters a rude name: says so, does not join, and joins once it is changed', async () => {
    typeName('sh1t');
    await press('Join');
    expect(text()).toContain('Pick a friendlier name');
    expect(page.querySelector('input')).not.toBeNull();
    expect(joins).toBe(0);
    typeName('x'.repeat(30));
    await press('Join');
    expect(text()).toContain('24 letters or fewer');
    typeName('');
    await press('Join');
    expect(text()).toContain('Type a name');
    typeName('Holly');
    await press('Join');
    await tick(1000);
    expect(text()).toContain('You are Holly');
    expect(joins).toBe(1);
    expect(joinedNames).toEqual(['Holly']);
  });

  it('gets from the QR code to a wish on the stage in three taps: join, a toy, a city', async () => {
    await press('Join'); // 1
    await tick(1000);
    expect(text()).toContain('3 of 3 left');
    await wish('Drone', 'Denver');
    await tick(1000);
    const mine = show.snapshot().wishes.filter((w) => w.cityId === 'denver' && w.toyId === 'drone');
    expect(mine).toHaveLength(1);
    expect(text()).toContain('2 of 3 left');
    expect(text()).toContain('Drone for Denver');
  });

  it('shows both buttons on the home screen, with the toys, places and cards out of sight', async () => {
    await press('Join');
    await tick(1000);
    expect(text()).toContain('Make a wish');
    expect(text()).toContain('3 of 3 left');
    expect(text()).toContain('Cause chaos');
    expect(page.querySelectorAll('main button.np-pick')).toHaveLength(0);
  });

  it('takes a wish one step at a time and sends nothing until Send wish', async () => {
    await press('Join');
    await tick(1000);
    await press('Make a wish');
    expect(page.querySelectorAll('.np-pick').length).toBeGreaterThan(0);
    expect(text()).not.toContain('Denver'); // the toys come first, not the places
    await press('Drone');
    expect(text()).toContain('Denver'); // then the places
    expect(text()).not.toContain('Send wish');
    await press('Denver');
    expect(text()).toContain('Send wish'); // then the send step
    await tick(2000);
    expect(show.snapshot().wishes).toHaveLength(0);
    await press('Send wish');
    await tick(1000);
    expect(show.snapshot().wishes.map((w) => [w.toyId, w.cityId])).toEqual([['drone', 'denver']]);
    expect(text()).toContain('2 of 3 left'); // back home
  });

  it('lets the player step back and change the toy or the place before sending', async () => {
    await press('Join');
    await press('Make a wish');
    await press('Drone');
    await press('Back'); // to the toys
    await press('Robot');
    await press('Denver');
    await press('Back'); // to the places
    await press('Boulder');
    await press('Send wish');
    await tick(1000);
    expect(show.snapshot().wishes.map((w) => [w.toyId, w.cityId])).toEqual([['robot', 'boulder']]);
  });

  it('stops offering wishes once the three are used', async () => {
    await press('Join');
    for (const city of ['Denver', 'Boulder', 'Aspen']) {
      await wish('Train set', city);
      await tick(1000); // the phone holds the next wish until the stage shows this one
    }
    await tick(1000);
    expect(text()).toContain('0 of 3 left');
    expect(button('Make a wish').disabled).toBe(true);
    expect(show.snapshot().wishes).toHaveLength(3);
  });

  it('follows the stage: a wish moving on the floor shows on the phone within two seconds', async () => {
    await press('Join');
    await wish('Bicycle', 'Denver');
    await tick(1000);
    const before = text();
    expect(before).toContain('Your Bicycle is');
    // Let the floor work on it, a minute at a time, until it has left its first station.
    let progress = 0;
    for (let i = 0; i < 3000 && progress === 0; i += 1) {
      store.advance(1);
      progress = store.getState().audienceWishes[0]?.progress ?? 0;
    }
    expect(progress).toBeGreaterThan(0);
    expect(progress).toBeLessThan(1);
    await tick(1999);
    expect(text()).toContain(`${String(Math.round(progress * 100))}% done`);
    expect(text()).not.toBe(before);
  });

  it('says Wrapped! and then Delivered to the city', async () => {
    await press('Join');
    await wish('Robot', 'Denver');
    await tick(1000);
    for (let i = 0; i < 4000 && store.getState().audienceWishes[0]?.stage !== 'wrapped'; i += 1)
      store.advance(30);
    await tick(1000);
    expect(text()).toContain('Wrapped!');
    show.handle({
      id: 'jump',
      uid: 'stage',
      ts: 0,
      key: 'k',
      type: 'jumpToChristmasEve',
      payload: {},
    });
    store.dispatch({ type: 'launch' });
    await tick(1000);
    expect(text()).not.toContain('Delivered to Denver!');
    await tick(untilPing(show, 'denver'));
    expect(text()).toContain('Delivered to Denver!');
  });

  it('catches up after the phone sleeps: it opens the room again and shows the latest', async () => {
    await press('Join');
    await wish('Bicycle', 'Denver');
    await tick(1000);
    const joinsBefore = joins;
    sleepers.sleep(true);
    for (let i = 0; i < 4000 && store.getState().audienceWishes[0]?.stage !== 'wrapped'; i += 1)
      store.advance(30);
    await tick(3000);
    expect(text()).not.toContain('Wrapped!');
    sleepers.sleep(false);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await flush();
    expect(joins).toBeGreaterThan(joinsBefore);
    expect(text()).toContain('Wrapped!');
    expect(text()).toContain('Live with the stage');
  });

  /** The id this phone saved when it joined. */
  const joinedPlayerId = (): string | undefined => {
    const key = Object.keys(localStorage).find((k) => localStorage.getItem(k)?.includes('Jingle'));
    const saved = key === undefined ? null : localStorage.getItem(key);
    return saved === null ? undefined : (JSON.parse(saved) as { uid?: string }).uid;
  };

  /** The host publishes a snapshot with a helping round open, and records the commands it hears. */
  const openRound = async () => {
    stopPublishing();
    const heard: Command[] = [];
    host.onCommand((c) => heard.push(c));
    await host.publish({
      ...show.snapshot(),
      round: {
        id: 'round-1',
        disaster: 'blizzard',
        openedAt: 1,
        taps: 0,
        tapTarget: 100,
        deadline: 60_000,
        phase: 'helping',
      },
    });
    await flush();
    return heard;
  };

  it('batches HELP FIX IT taps into helpFix commands from this player', async () => {
    await press('Join');
    await tick(1000);
    const heard = await openRound();
    await untilTappable();
    for (let i = 0; i < 12; i += 1) {
      act(() => {
        button('HELP FIX IT').click();
      });
    }
    expect(heard.filter((c) => c.type === 'helpFix')).toEqual([]);
    await tick(400);
    const helps = heard.filter((c) => c.type === 'helpFix');
    expect(helps).toHaveLength(1);
    expect(helps[0]?.payload).toEqual({ roundId: 'round-1', taps: 12 });
    expect(helps[0]?.uid).toBe(joinedPlayerId());
    expect(text()).not.toContain('not counted');
    // Each tap is seen to land: a +1 over the button and this phone's own count.
    expect(page.querySelector('.np-help__burst')?.textContent).toBe('+1');
    expect(page.querySelector('.np-help__mine')?.textContent).toBe('You: 12');
  });

  it('ignores taps while the takeover is up and for a moment after, so a tap meant for it never counts', async () => {
    await press('Join');
    await tick(1000);
    const heard = await openRound();
    // The takeover covers HELP FIX IT: a tap that lands on it is the takeover's, not the room's.
    act(() => {
      button('HELP FIX IT').click();
    });
    expect(text()).toContain('You: 0');
    await tick(ROUND_TAKEOVER_MS + 100);
    expect(page.querySelector('.np-chaos')).toBeNull();
    // The takeover has just gone: the tap that closed it must not land on the button under it.
    act(() => {
      button('HELP FIX IT').click();
    });
    expect(text()).toContain('You: 0');
    await tick(HELP_TAP_GUARD_MS + 100);
    act(() => {
      button('HELP FIX IT').click();
    });
    expect(text()).toContain('You: 1');
    await tick(400);
    expect(heard.filter((c) => c.type === 'helpFix').map((c) => c.payload)).toEqual([
      { roundId: 'round-1', taps: 1 },
    ]);
  });

  it('counts a held key once: the repeats of one Enter press are not taps', async () => {
    await press('Join');
    await tick(1000);
    await openRound();
    await untilTappable();
    const tap = button('HELP FIX IT');
    const repeat = new KeyboardEvent('keydown', {
      key: 'Enter',
      repeat: true,
      cancelable: true,
      bubbles: true,
    });
    act(() => {
      tap.dispatchEvent(repeat);
    });
    expect(repeat.defaultPrevented).toBe(true);
    const first = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true, bubbles: true });
    act(() => {
      tap.dispatchEvent(first);
    });
    expect(first.defaultPrevented).toBe(false);
  });

  it('says so when the phone loses the stage while tapping', async () => {
    await press('Join');
    await tick(1000);
    const heard = await openRound();
    await untilTappable();
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    for (let i = 0; i < 3; i += 1) {
      act(() => {
        button('HELP FIX IT').click();
      });
    }
    await tick(400);
    expect(text()).toContain('Lost the stage while helping.');
    expect(text()).toContain('3 taps were not counted.');
    expect(heard.filter((c) => c.type === 'helpFix')).toEqual([]);
  });

  const publishRound = async (extra: Record<string, unknown>) => {
    await host.publish({ ...show.snapshot(), ...extra });
    await flush();
  };
  const round = (over: Record<string, unknown> = {}) => ({
    id: 'round-1',
    disaster: 'blizzard',
    openedAt: 1,
    taps: 30,
    tapTarget: 100,
    deadline: 60_000,
    phase: 'helping',
    ...over,
  });

  it('shows the takeover, then a HELP FIX IT screen with the fix, the meter and the seconds', async () => {
    await press('Join');
    await tick(1000);
    await openRound();
    expect(text()).toContain('Get ready to help fix it');
    await tick(4000);
    expect(text()).not.toContain('Get ready');
    expect(page.querySelector('.np-help')).not.toBeNull();
    expect(text()).toContain('Fix: ');
    expect(text()).toContain('0 / 100 taps');
    expect(text()).toMatch(/\d+s left/);
    expect(page.querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('says how the round ended and how many taps this phone gave, then returns to the wish screen', async () => {
    await press('Join');
    await tick(1000);
    await openRound();
    await untilTappable();
    for (let i = 0; i < 3; i += 1) {
      act(() => {
        button('HELP FIX IT').click();
      });
    }
    await publishRound({
      round: null,
      lastRound: {
        id: 'round-1',
        disaster: 'blizzard',
        openedAt: 1,
        closedAt: 2,
        taps: 100,
        tapTarget: 100,
        outcome: 'fixedByRoom',
      },
    });
    expect(page.querySelector('.np-help')).toBeNull();
    expect(text()).toContain('The room fixed it!');
    expect(text()).toContain('You helped with 3 taps');
    await tick(7000);
    expect(text()).not.toContain('You helped with');
    expect(text()).toContain('Make a wish');
  });

  /** One finger tap: it lands on the top-most thing at that place, as on a real phone. */
  const fingerTap = () => {
    const top = [
      '.np-shield',
      '.np-end',
      '.np-help__tap',
      '.np-pick',
      '.np-phone__home .np-button',
    ];
    for (const selector of top) {
      const found = page.querySelector<HTMLElement>(selector);
      if (found === null) continue;
      if (selector !== '.np-shield') {
        act(() => {
          found.click();
        });
      }
      return;
    }
  };

  it('ignores a mashing hand through the round end: the card stays up, then nothing opens until a deliberate tap', async () => {
    await press('Join');
    await tick(1000);
    const heard = await openRound();
    await untilTappable();
    for (let i = 0; i < 3; i += 1) fingerTap();
    await publishRound({
      round: null,
      lastRound: {
        id: 'round-1',
        disaster: 'blizzard',
        openedAt: 1,
        closedAt: 2,
        taps: 100,
        tapTarget: 100,
        outcome: 'fixedByRoom',
      },
    });
    expect(text()).toContain('The room fixed it!');
    // Ten taps a second, for as long as the card's guard and the settle after it.
    for (let at = 0; at < ENDED_GUARD_MS - 100; at += 100) {
      await tick(100);
      fingerTap();
      expect(text()).toContain('The room fixed it!');
    }
    await tick(200);
    expect(page.querySelector('.np-end')?.getAttribute('data-live')).toBe('true');
    fingerTap(); // The first tap after the guard closes the card.
    expect(page.querySelector('.np-end')).toBeNull();
    for (let at = 0; at < ENDED_SETTLE_MS - 100; at += 100) {
      fingerTap();
      await tick(100);
      expect(text()).not.toContain('Pick a toy');
    }
    await tick(200);
    expect(text()).not.toContain('Pick a toy');
    expect(heard.filter((c) => c.type === 'makeWish')).toEqual([]);
    expect(page.querySelector('.np-shield')).toBeNull();
    // After that a tap on Make a wish is deliberate and works.
    await press('Make a wish');
    expect(text()).toContain('Pick a toy');
  });

  it('says why the chaos button is shut, and opens it when a slot is open', async () => {
    await press('Join');
    await tick(1000);
    await publishRound({ chaosSlot: 'calm' });
    expect(button('Cause chaos').disabled).toBe(true);
    expect(text()).toContain('Calm time');
    await publishRound({ chaosSlot: 'slotTaken' });
    expect(text()).toContain('Slot taken');
    await publishRound({ chaosSlot: 'noneLeft' });
    expect(text()).toContain('No disasters left');
    await publishRound({ chaosSlot: 'open' });
    expect(button('Cause chaos').disabled).toBe(false);
    expect(text()).toContain('Slot open');
    await publishRound({ chaosSlot: 'open', round: round() });
    expect(button('Cause chaos').disabled).toBe(true);
    expect(text()).toContain('A round is on');
  });

  it('remembers the sound switch on the device', async () => {
    await press('Join');
    expect(text()).toContain('Sound on');
    await press('Sound on');
    expect(text()).toContain('Sound off');
    expect(localStorage.getItem('npmc-phone-sound')).toBe('off');
    await remount(createFeedback({}));
    expect(text()).toContain('Sound off');
  });

  it('says so when the phone is offline, and keeps the last update on screen', async () => {
    await press('Join');
    await tick(1000);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(text()).toContain('No connection');
    expect(text()).toContain('of 3 left');
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await flush();
    expect(text()).toContain('Live with the stage');
  });

  it('comes back as the same elf after a reload, without a second Join tap', async () => {
    await press('Join');
    await tick(1000);
    act(() => {
      root?.unmount();
    });
    root = createRoot(page);
    act(() => {
      root?.render(
        <PhoneScreen
          content={content}
          service={createLocalRoomService({ channel: sleepers.make })}
          roomId={ROOM}
          storage={localStorage}
          random={() => 0.5}
        />,
      );
    });
    await flush();
    expect(text()).toContain('You are Jingle Toes');
    expect(text()).not.toContain('New name');
  });

  // --- Alerts and chaos cards ------------------------------------------------------------
  /** A browser with a Web Audio context that records notes and a wake lock; `vibrates` makes it an Android phone. */
  function device(vibrates: boolean) {
    const played: number[] = [];
    class FakeContext {
      state = 'suspended';
      currentTime = 0;
      destination = {};
      resume() {
        this.state = 'running';
        return Promise.resolve();
      }
      close() {
        return Promise.resolve();
      }
      createGain() {
        return {
          gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
          connect: vi.fn(),
        };
      }
      createOscillator() {
        return {
          frequency: {
            set value(hertz: number) {
              played.push(hertz);
            },
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }
    }
    const vibrate = vi.fn<(pattern: number[]) => boolean>(() => true);
    const sentinel = { released: false, release: () => Promise.resolve() };
    const env: FeedbackEnv = {
      audioContext: FakeContext as unknown as new () => AudioContext,
      wakeLock: { request: () => Promise.resolve(sentinel as unknown as WakeLockSentinel) },
      ...(vibrates ? { vibrate } : {}),
    };
    return { feedback: createFeedback(env), played, vibrate };
  }

  const remount = async (feedback: ReturnType<typeof device>['feedback']) => {
    act(() => {
      root?.unmount();
    });
    root = createRoot(page);
    act(() => {
      root?.render(
        <StrictMode>
          <PhoneScreen
            content={content}
            service={createLocalRoomService({ channel: sleepers.make })}
            roomId={ROOM}
            storage={localStorage}
            random={() => 0}
            feedback={feedback}
          />
        </StrictMode>,
      );
    });
    await flush();
  };

  const wrapFirstWish = async () => {
    for (let i = 0; i < 4000 && store.getState().audienceWishes[0]?.stage !== 'wrapped'; i += 1)
      store.advance(30);
    await tick(1000);
  };
  const deliver = async () => {
    show.handle({
      id: 'jump',
      uid: 'stage',
      ts: 0,
      key: 'k',
      type: 'jumpToChristmasEve',
      payload: {},
    });
    store.dispatch({ type: 'launch' });
    await tick(untilPing(show, 'denver'));
    await tick(1000);
  };

  it('an Android phone vibrates and jingles once for wrapped and once for delivered, and does not flash', async () => {
    const android = device(true);
    await remount(android.feedback);
    await press('Join');
    await wish('Robot', 'Denver');
    await tick(1000);
    expect(android.vibrate).not.toHaveBeenCalled();
    await wrapFirstWish();
    expect(android.vibrate.mock.calls).toEqual([[[200]]]);
    expect(android.played).toHaveLength(2);
    await tick(5000); // Five more snapshots saying the same thing: no second alert.
    expect(android.vibrate).toHaveBeenCalledTimes(1);
    await deliver();
    await tick(5000);
    expect(android.vibrate).toHaveBeenCalledTimes(2);
    expect(android.vibrate.mock.calls[1]?.[0]).toEqual([200, 100, 200, 100, 400]);
    expect(android.played).toHaveLength(6);
    expect(page.querySelector('.np-flash')).toBeNull();
  });

  it('an unsilenced iPhone flashes with confetti and jingles, once per alert', async () => {
    const iphone = device(false);
    await remount(iphone.feedback);
    await press('Join');
    expect(text()).toContain('cannot vibrate');
    await wish('Robot', 'Denver');
    await tick(1000);
    expect(page.querySelector('.np-flash')).toBeNull();
    await wrapFirstWish();
    const flash = page.querySelector('.np-flash');
    expect(flash?.textContent).toContain('Wrapped!');
    expect(flash?.querySelectorAll('.np-flash__bit').length).toBeGreaterThan(0);
    expect(iphone.played).toHaveLength(2);
    // It goes away on its own, and the next snapshots do not bring it back.
    await tick(FLASH_MS + 1);
    expect(page.querySelector('.np-flash')).toBeNull();
    await tick(5000);
    expect(page.querySelector('.np-flash')).toBeNull();
    expect(iphone.played).toHaveLength(2);
    await deliver();
    expect(page.querySelector('.np-flash')?.textContent).toContain('Delivered to Denver!');
    expect(iphone.played).toHaveLength(6);
    act(() => {
      page.querySelector<HTMLButtonElement>('.np-flash')?.click();
    });
    expect(page.querySelector('.np-flash')).toBeNull();
  });

  it('does not repeat an alert after the page reloads', async () => {
    const first = device(true);
    await remount(first.feedback);
    await press('Join');
    await wish('Robot', 'Denver');
    await tick(1000);
    await wrapFirstWish();
    expect(first.vibrate).toHaveBeenCalledTimes(1);
    const second = device(true);
    await remount(second.feedback);
    await tick(3000);
    expect(text()).toContain('Wrapped!');
    expect(second.vibrate).not.toHaveBeenCalled();
    await deliver();
    expect(second.vibrate).toHaveBeenCalledTimes(1);
  });

  it('says alerts are off after a reload, until the player taps Turn on alerts', async () => {
    await press('Join');
    const reloaded = device(true);
    await remount(reloaded.feedback);
    expect(text()).toContain('off until you tap Turn on alerts');
    await press('Turn on alerts');
    expect(text()).not.toContain('Turn on alerts');
    expect(text()).not.toContain('cannot vibrate');
  });

  it('says so when the browser has neither sound nor a wake lock', async () => {
    await remount(createFeedback({}));
    await press('Join');
    expect(text()).toContain('cannot vibrate');
    expect(text()).toContain('Sound is not available');
    expect(text()).toContain('may lock its screen');
  });

  const card = (n: number): HTMLButtonElement => {
    const found = page.querySelector<HTMLButtonElement>(
      `[aria-label="Face-down chaos card ${String(n)}"]`,
    );
    if (found === null) throw new Error(`no chaos card ${String(n)}`);
    return found;
  };

  it('joins with a typed name the stage keeps, and the stage counts the phone', async () => {
    typeName('Rudolph the Red');
    await press('Join');
    await tick(1000);
    expect(joinedNames).toEqual(['Rudolph the Red']);
    expect(show.snapshot().playerCount).toBe(1);
    expect(page.querySelector('[data-link]')?.getAttribute('data-link')).toBe('live');
  });

  it('says so when the stage never counts the phone, instead of staying Live with the stage', async () => {
    vi.spyOn(show, 'join').mockImplementation(() => undefined);
    await press('Join');
    await tick(1000);
    expect(text()).toContain('Live with the stage'); // nothing is known yet
    await tick(6000);
    expect(page.querySelector('[data-link]')?.getAttribute('data-link')).toBe('refused');
    expect(text()).toContain('The stage did not accept this phone');
    expect(text()).not.toContain('Live with the stage');
    expect(button('Make a wish').disabled).toBe(true);
    expect(button('Cause chaos').disabled).toBe(true);
  });

  it('says the room could not be joined when the join itself fails', async () => {
    const failing = {
      create: () => Promise.reject(new Error('no')),
      join: () => Promise.reject(new Error('the room is gone')),
    };
    act(() => {
      root?.render(
        <PhoneScreen
          content={content}
          service={failing}
          roomId={ROOM}
          storage={localStorage}
          random={() => 0}
        />,
      );
    });
    await press('Join');
    expect(text()).toContain('Could not join the stage: the room is gone');
    expect(text()).toContain('Cannot reach the stage');
    expect(button('Make a wish').disabled).toBe(true);
  });

  it('holds Make a wish until the show runs, says why, and spends no wish; then lets it through', async () => {
    const real = show.snapshot.bind(show);
    const lobby = vi
      .spyOn(show, 'snapshot')
      .mockImplementation(() => ({ ...real(), phase: 'lobby' as const }));
    await press('Join');
    await tick(1000);
    expect(button('Make a wish').disabled).toBe(true);
    expect(text()).toContain('Opens when the show starts');
    expect(text()).not.toContain('3 of 3 left');
    lobby.mockRestore();
    await tick(1000);
    expect(button('Make a wish').disabled).toBe(false);
    expect(text()).toContain('3 of 3 left');
    await wish('Drone', 'Denver');
    await tick(1000);
    expect(show.snapshot().wishes).toHaveLength(1);
    expect(text()).toContain('2 of 3 left');
  });

  it('counts a wish only once the stage has it, holds Make a wish meanwhile, and says when the stage refused it', async () => {
    await press('Join');
    await tick(1000);
    // The stage never hears this one: its snapshot never shows it.
    const real = show.snapshot.bind(show);
    const hidden = vi.spyOn(show, 'snapshot').mockImplementation(() => ({ ...real(), wishes: [] }));
    await wish('Drone', 'Denver');
    expect(text()).toContain('Sending…');
    expect(button('Make a wish').disabled).toBe(true);
    await tick(1000);
    expect(text()).not.toContain('2 of 3 left'); // the count never dips for a wish the stage lacks
    await tick(6000);
    expect(text()).toContain('3 of 3 left');
    expect(text()).toContain('The stage did not accept your last wish');
    expect(button('Make a wish').disabled).toBe(false);
    hidden.mockRestore();
    await tick(1000);
    expect(text()).toContain('2 of 3 left'); // a late snapshot that does show it settles the count
    expect(text()).not.toContain('did not accept');
  });

  it('names the toy on the place step', async () => {
    await press('Join');
    await tick(1000);
    await press('Make a wish');
    await press('Drone');
    expect(text()).toContain('🛸 Drone → pick a place');
  });

  it('shows three face-down cards; one pick lands a disaster on the stage and spends all three', async () => {
    await press('Join');
    await tick(1000);
    expect(page.querySelector('[aria-label^="Face-down chaos card"]')).toBeNull(); // hidden until the button
    await press('Cause chaos');
    expect([1, 2, 3].map((n) => card(n).disabled)).toEqual([false, false, false]);
    act(() => {
      card(2).click();
    });
    await flush();
    await tick(2000);
    // The tap sent the card at once, with no confirm step, and the phone is back home with the button spent.
    expect(page.querySelector('[aria-label^="Face-down chaos card"]')).toBeNull();
    expect(button('Cause chaos').disabled).toBe(true);
    expect(text()).toContain('Your card is played');
    expect(show.ignored().overLimit).toBe(0);
    expect(show.snapshot().lastDisaster !== null || store.getState().disasterQueue.length > 0).toBe(
      true,
    );
  });

  it('takes the screen over with the chaos alert when a card is played, naming what it caused', async () => {
    await press('Join');
    await tick(1000);
    expect(page.querySelector('.np-chaos')).toBeNull();
    await press('Cause chaos');
    act(() => {
      card(2).click();
    });
    await flush();
    // Inside .np-root, where the kit's reduced-motion rule stops every animation and shows the takeover still.
    expect(page.querySelector('.np-root .np-chaos')).not.toBeNull();
    expect(page.querySelector('.np-chaos__count')?.textContent).toBe('3');
    for (let waited = 0; show.snapshot().lastDisaster === null && waited < 8; waited += 1) {
      await tick(1000);
    }
    await tick(1000);
    const last = show.snapshot().lastDisaster;
    const name = content.disasters.find((d) => d.id === last)?.name;
    expect(name).toBeDefined();
    expect(page.querySelector('.np-chaos')?.textContent).toContain(`You caused: ${name ?? ''}!`);
  });

  it('says the card is on its way until a disaster strikes, then clears when tapped', async () => {
    await press('Join');
    await tick(1000);
    await press('Cause chaos');
    act(() => {
      card(1).click();
    });
    await flush();
    expect(page.querySelector('.np-chaos')?.textContent).toContain('Your card is on its way!');
    act(() => {
      page.querySelector<HTMLButtonElement>('.np-chaos')?.click();
    });
    expect(page.querySelector('.np-chaos')).toBeNull();
    expect(text()).toContain('Your card is played');
  });

  it('clears by itself when the player does not tap it away', async () => {
    await press('Join');
    await tick(1000);
    await press('Cause chaos');
    act(() => {
      card(3).click();
    });
    await flush();
    expect(page.querySelector('.np-chaos')).not.toBeNull();
    // The card's takeover, then the round's, each clear on their own.
    for (let spent = 0; spent < CHAOS_SHOW_MS + 2 * ROUND_TAKEOVER_MS + 1000; spent += 1000) {
      await tick(1000);
    }
    expect(page.querySelector('.np-chaos')).toBeNull();
  });

  it('keeps the card spent after a reload, so a phone cannot play two', async () => {
    await press('Join');
    await tick(1000);
    await press('Cause chaos');
    act(() => {
      card(1).click();
    });
    await flush();
    await remount(device(true).feedback);
    await tick(1000);
    expect(button('Cause chaos').disabled).toBe(true);
    expect(text()).toContain('Your card is played');
  });

  it('ends on a finale card with the final Readiness, and the link to the code only when one is configured', async () => {
    await press('Join');
    show.handle({
      id: 'jump',
      uid: 'stage',
      ts: 0,
      key: 'k',
      type: 'jumpToChristmasEve',
      payload: {},
    });
    store.dispatch({ type: 'launch' });
    await tick(1000);
    expect(text()).not.toContain('Christmas Readiness');
    await tick(content.cities.length * 1500 + 2000);
    expect(show.snapshot().phase).toBe('finale');
    expect(page.querySelector('.np-finale-card')).not.toBeNull();
    expect(text()).toMatch(/Christmas is (saved|cancelled)/);
    expect(text()).toMatch(/\d+% Christmas Readiness/);
    expect(page.querySelector('.np-finale-card a')).toBeNull();
    expect(text()).not.toContain('Get the code');

    const service = createLocalRoomService({ channel: sleepers.make, newRoomId: () => ROOM });
    act(() => {
      root?.render(
        <StrictMode>
          <PhoneScreen
            content={content}
            service={service}
            roomId={ROOM}
            storage={localStorage}
            random={() => 0}
            sourceUrl="https://code.example.test/north-pole"
          />
        </StrictMode>,
      );
    });
    await tick(1000);
    const link = page.querySelector('.np-finale-card a');
    expect(link?.getAttribute('href')).toBe('https://code.example.test/north-pole');
    expect(link?.getAttribute('rel')).toContain('noopener');
  });

  it('disables the cards when the show is not running, and says why', async () => {
    await press('Join');
    show.handle({
      id: 'jump',
      uid: 'stage',
      ts: 0,
      key: 'k',
      type: 'jumpToChristmasEve',
      payload: {},
    });
    await tick(1000);
    expect(button('Cause chaos').disabled).toBe(true);
    expect(text()).toContain('The sleigh is flying! Watch the big screen');
    expect(text()).not.toContain('Opens when the show starts');
  });
});

describe('a link with no room', () => {
  it('says to scan the code instead of failing quietly', () => {
    const page = document.createElement('div');
    const root = createRoot(page);
    act(() => {
      root.render(
        <PhoneScreen
          content={content}
          service={createLocalRoomService()}
          roomId={null}
          storage={localStorage}
        />,
      );
    });
    expect(page.textContent).toContain('Scan the code');
    act(() => {
      root.unmount();
    });
  });
});
