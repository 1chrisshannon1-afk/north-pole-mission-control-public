// Only the audience decides Christmas. The whole show on the real content, one pathway at a time:
// nobody plays, the room fixes every round, the room fixes some (with and without the Head Elf's plan
// accepted), the presenter alone. A fake clock
// stands in for the seconds; the presenter only launches (and, in the last pathway, presses what is left).
import { describe, expect, it } from 'vitest';
import type { Clock, KeyValueStore } from './showrunner';
import type { Command, PlayerRecord } from './contracts';
import { content } from './content';
import { createShow, startHost } from './showrunner';
import { planPlaybook } from './sim-core';

const KEY = 'remote-key';
const SEEDS = Array.from({ length: 30 }, (_, i) => i + 1);
const ROUNDS = content.tuning['roundMaxDisasters'] ?? NaN;
const CANCELLED_LINE = content.tuning['justSavedReadinessPercent'] ?? NaN;
const SAVED_LINE = content.tuning['savedReadinessPercent'] ?? NaN;
/** A whole show over 30 seeds, once per pathway. */
const LONG = { timeout: 120_000 };
const elf: PlayerRecord = { uid: 'sparkle-pockets-0000000', elfName: 'Sparkle Pockets' };

/** A clock a test moves by hand: timers fire as it passes them. */
function fakeClock(): Clock & { advance: (ms: number) => void } {
  let time = 0;
  let nextId = 0;
  const timers = new Map<number, { ms: number; due: number; fn: () => void }>();
  return {
    now: () => time,
    every(ms, fn) {
      const id = nextId++;
      timers.set(id, { ms, due: time + ms, fn });
      return () => {
        timers.delete(id);
      };
    },
    advance(ms) {
      const end = time + ms;
      for (;;) {
        const next = [...timers.values()]
          .filter((t) => t.due <= end)
          .sort((a, b) => a.due - b.due)[0];
        if (next === undefined) break;
        time = next.due;
        next.due += next.ms;
        next.fn();
      }
      time = end;
    },
  };
}

const memoryStorage = (): KeyValueStore => {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
};

interface Played {
  outcome: string;
  readiness: number;
  rounds: number;
}

interface Pathway {
  /** The rounds (by order, from 0) the room fixes. */
  room: readonly number[];
  /** The presenter presses everything that is left (F, H, A) on every round. */
  presenterPresses?: boolean;
  /** The presenter accepts the Head Elf's plan (the playbook's, as offline) on every round. */
  plans?: boolean;
  /** Phones that each make three wishes on the first day. */
  wishers?: number;
}

/** Plays one show from the first day to the ending, and says how it ended. */
function play(seed: number, way: Pathway): Played {
  const clock = fakeClock();
  const host = startHost({ content, seed, storage: memoryStorage(), clock, phase: 'running' });
  const show = createShow({
    store: host.store,
    shadow: host.shadow,
    clock,
    remoteKey: KEY,
    roster: host.roster,
  });
  show.join(elf);
  for (let p = 0; p < (way.wishers ?? 0); p++) {
    const uid = `wisher-${String(p).padStart(16, '0')}`;
    show.join({ uid, elfName: `Wisher ${String(p)}` });
    for (let w = 0; w < 3; w++) {
      const toy = content.toys[(p * 3 + w) % content.toys.length];
      const city = content.cities.filter((c) => c.audience === true)[(p + w) % 5];
      show.handle({
        id: `wish-${uid}-${String(w)}`,
        uid,
        ts: 0,
        type: 'makeWish',
        payload: { toyId: toy?.id ?? '', cityId: city?.id ?? '' },
      });
    }
  }
  const remote = (type: Extract<Command, { key: string }>['type']): void => {
    show.handle({ id: type, uid: 'stage', ts: 0, key: KEY, type, payload: {} });
  };
  let planned: string | null = null;
  for (let second = 0; second < 3000 && host.store.getState().phase !== 'christmasEve'; second++) {
    clock.advance(1000);
    const { round } = host.store.getState();
    if (round === null) continue;
    if (way.presenterPresses === true) {
      remote('fixRound');
      remote('askHeadElf');
      remote('approvePlan');
    }
    if (way.plans === true && round.phase === 'helping' && planned !== round.id) {
      planned = round.id;
      // With nothing left to win back the playbook has no plan (the stage says the Head Elf could not answer).
      try {
        show.adoptPlan(planPlaybook(host.store.getState()).steps.map((step) => step.action));
      } catch {
        // No plan to accept: the room's taps carry out the disaster's own fix.
      }
    }
    if (round.phase === 'helping' && way.room.includes(host.store.getState().roundHistory.length)) {
      show.handle({
        id: `help-${round.id}`,
        uid: elf.uid,
        ts: 0,
        type: 'helpFix',
        payload: { roundId: round.id, taps: 20 },
      });
    }
  }
  const rounds = host.store.getState().roundHistory.length;
  remote('launch');
  clock.advance(120_000);
  const ending = show.ending();
  if (ending === null) throw new Error(`seed ${String(seed)}: the show did not end`);
  show.stop();
  host.stop();
  return { outcome: ending.outcome, readiness: ending.readiness, rounds };
}

const everyRound = Array.from({ length: ROUNDS }, (_, i) => i);
const runs = (way: Pathway): Played[] => SEEDS.map((seed) => play(seed, way));

describe('only the audience decides Christmas', () => {
  it('nobody participating always fails', LONG, () => {
    for (const p of runs({ room: [] })) {
      expect(p.rounds).toBe(ROUNDS);
      expect(p.outcome).toBe('cancelled');
      expect(p.readiness).toBeLessThanOrEqual(CANCELLED_LINE - 5);
    }
  });

  it('a room that fixes every round always saves Christmas', LONG, () => {
    for (const p of runs({ room: everyRound })) {
      expect(p.outcome).toBe('saved');
      expect(p.readiness).toBeGreaterThanOrEqual(SAVED_LINE);
    }
  });

  it('a room that fixes 1 of 5 is never saved outright', LONG, () => {
    for (const room of [[0], [2], [4]]) {
      for (const p of runs({ room })) expect(p.outcome).not.toBe('saved');
    }
  });

  it('accepting the Head Elf plan every round changes nothing when nobody taps', LONG, () => {
    for (const p of runs({ room: [], plans: true })) {
      expect(p.outcome).toBe('cancelled');
      expect(p.readiness).toBeLessThanOrEqual(CANCELLED_LINE - 5);
    }
  });

  it('a room that fixes every round with the plan accepted always saves Christmas', LONG, () => {
    for (const p of runs({ room: everyRound, plans: true })) expect(p.outcome).toBe('saved');
  });

  it('a room that fixes 1 of 5 with the plan accepted is never saved outright', LONG, () => {
    for (const room of [[0], [2], [4]]) {
      for (const p of runs({ room, plans: true })) expect(p.outcome).not.toBe('saved');
    }
  });

  it(
    'a room of 30 that wishes and fixes every round, with the plan accepted, always saves',
    LONG,
    () => {
      for (const p of runs({ room: everyRound, wishers: 30, plans: true })) {
        expect(p.outcome).toBe('saved');
      }
    },
  );

  it('a room of 30 that only wishes still fails: wishes give the elves more to build', LONG, () => {
    for (const p of runs({ room: [], wishers: 30 })) expect(p.outcome).toBe('cancelled');
  });

  it('the presenter alone fails: F, H and A change nothing', LONG, () => {
    for (const p of runs({ room: [], presenterPresses: true })) {
      expect(p.outcome).toBe('cancelled');
      expect(p.readiness).toBeLessThanOrEqual(CANCELLED_LINE - 5);
    }
  });
});
