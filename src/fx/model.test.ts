import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../contracts';
import {
  createFx,
  FULL_LIMITS,
  LOW_POWER_LIMITS,
  MAX_STEP_MS,
  REDUCED_LIMITS,
  TAKEOVER_MS,
  TAKEOVER_WAITING_LIMIT,
} from './model';
import type { WalkerScene, WalkerWish } from './walkers';

/** A small seeded generator, so the effects are the same every run. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const wrapped: GameEvent = { type: 'wishWrapped', wishId: 'w1' };
const built: GameEvent = { type: 'toyBuilt', toyId: 'robot', station: 'woodshop' };
/** The strip as the stage lays it out: six stations, then Parts and Reindeer, eight cells across. */
const scene = (wishes: WalkerWish[]): WalkerScene => ({
  wishes,
  spots: { xs: Array.from({ length: 6 }, (_, i) => (i + 0.5) / 8), laneY: 0.78 },
});
const wish = (id: string, over: Partial<WalkerWish> = {}): WalkerWish => ({
  id,
  name: 'Chris',
  emoji: '🧸',
  stage: 'building',
  station: 0,
  ...over,
});
const struck: GameEvent = { type: 'disasterStruck', disaster: 'conveyorJam' };
const blizzard: GameEvent = { type: 'disasterStruck', disaster: 'blizzard' };
const saved: GameEvent = {
  type: 'christmasOutcome',
  outcome: 'saved',
  delivered: 9,
  total: 10,
  readiness: 90,
};
const cancelled: GameEvent = { ...saved, outcome: 'cancelled' };

const make = (settings = {}) => createFx({ random: seeded(7), settings });
const run = (fx: ReturnType<typeof make>, ms: number) => {
  for (let t = 0; t < ms; t += 16) fx.tick(16);
};

describe('snow', () => {
  it('fall and move with time alone, up to the limit', () => {
    const fx = make();
    run(fx, 200);
    expect(fx.view().flakes).toHaveLength(FULL_LIMITS.snow);
    const before = fx.view().flakes.map((f) => f.y);
    run(fx, 160);
    expect(fx.view().flakes.map((f) => f.y)).not.toEqual(before);
  });

  it('keep every flake on the screen', () => {
    const fx = make();
    run(fx, 60_000);
    for (const f of fx.view().flakes) {
      expect(f.y).toBeGreaterThanOrEqual(-0.05);
      expect(f.y).toBeLessThanOrEqual(1.05);
      expect(f.x).toBeGreaterThanOrEqual(-0.05);
      expect(f.x).toBeLessThanOrEqual(1.05);
    }
  });

  it('are blown harder by a blizzard, then settle', () => {
    const fx = make();
    run(fx, 100);
    fx.handle(blizzard);
    fx.tick(16);
    expect(fx.view().wind).toBe(1);
    run(fx, 6000);
    expect(fx.view().wind).toBe(0);
  });
});

describe('confetti', () => {
  it('bursts when a wish is wrapped and falls away', () => {
    const fx = make();
    fx.handle(wrapped);
    expect(fx.view().pieces.length).toBeGreaterThan(0);
    run(fx, 4000);
    expect(fx.view().pieces).toHaveLength(0);
  });

  it('is biggest for a saved Christmas and absent for a cancelled one', () => {
    const big = make();
    big.handle(saved);
    const small = make();
    small.handle(wrapped);
    expect(big.view().pieces.length).toBeGreaterThan(small.view().pieces.length);
    const none = make();
    none.handle(cancelled);
    expect(none.view().pieces).toHaveLength(0);
  });

  it('never exceeds its limit however many events arrive', () => {
    const fx = make();
    for (let i = 0; i < 1000; i += 1) fx.handle(saved);
    expect(fx.view().pieces.length).toBeLessThanOrEqual(FULL_LIMITS.confetti);
  });
});

describe('the walkers in the model', () => {
  it('follow the wishes handed in, and a toy being built alone makes none', () => {
    const fx = make();
    fx.handle(built);
    expect(fx.view().walkers).toHaveLength(0);
    fx.setScene(scene([wish('a')]));
    expect(fx.view().walkers.map((w) => w.id)).toEqual(['a']);
  });

  it('are capped at the limit', () => {
    const fx = make();
    fx.setScene(scene(Array.from({ length: 30 }, (_, i) => wish(`w${String(i)}`))));
    expect(fx.view().walkers.length).toBeLessThanOrEqual(FULL_LIMITS.walkers);
  });

  it('walk on with time and keep walking after a switch changes the limits', () => {
    const fx = make();
    fx.setScene(scene([wish('a', { station: 2 })]));
    const before = fx.view().walkers[0]?.x ?? 0;
    run(fx, 400);
    expect(fx.view().walkers[0]?.x).toBeGreaterThan(before);
    fx.configure({ lowPower: true });
    expect(fx.view().walkers).toHaveLength(1);
  });
});

describe('a disaster', () => {
  it('flashes and shakes, and both die away', () => {
    const fx = make();
    fx.handle(struck);
    fx.tick(16);
    expect(fx.view().flash).toBeGreaterThan(0);
    const moved = fx.view().shake;
    expect(Math.abs(moved.x) + Math.abs(moved.y)).toBeGreaterThan(0);
    run(fx, 2000);
    expect(fx.view().flash).toBe(0);
    expect(fx.view().shake).toEqual({ x: 0, y: 0 });
  });
});

describe('events with no effect', () => {
  it('are ignored', () => {
    const fx = make();
    fx.handle({ type: 'stockLow', part: 'wood', remaining: 1 });
    fx.handle({ type: 'reindeerFound', reindeerId: 'blitzen' });
    expect(fx.view().pieces).toHaveLength(0);
    expect(fx.view().walkers).toHaveLength(0);
    expect(fx.view().flash).toBe(0);
  });
});

describe('the switches', () => {
  it('off: nothing is kept, drawn or started', () => {
    const fx = make({ effects: false });
    fx.handle(saved);
    fx.handle(built);
    fx.handle(struck);
    fx.setScene(scene([wish('a')]));
    run(fx, 500);
    const view = fx.view();
    expect([view.flakes, view.pieces, view.walkers].map((a) => a.length)).toEqual([0, 0, 0]);
    expect(view.flash).toBe(0);
  });

  it('turning off clears what is on screen, and turning on starts again', () => {
    const fx = make();
    fx.handle(saved);
    run(fx, 100);
    fx.configure({ effects: false });
    expect(fx.view().pieces).toHaveLength(0);
    expect(fx.view().flakes).toHaveLength(0);
    fx.configure({ effects: true });
    run(fx, 100);
    expect(fx.view().flakes.length).toBeGreaterThan(0);
  });

  it('low power: fewer of everything, no shake, walkers that stand still', () => {
    const fx = make({ lowPower: true });
    for (let i = 0; i < 200; i += 1) {
      fx.handle(saved);
      fx.handle(built);
    }
    fx.setScene(scene([wish('a', { station: 3 })]));
    fx.handle(struck);
    run(fx, 100);
    const view = fx.view();
    expect(view.flakes.length).toBeLessThanOrEqual(LOW_POWER_LIMITS.snow);
    expect(view.pieces.length).toBeLessThanOrEqual(LOW_POWER_LIMITS.confetti);
    expect(view.walkers.length).toBeLessThanOrEqual(LOW_POWER_LIMITS.walkers);
    // Standing at the station from the first frame, never half way there.
    expect(view.walkers[0]?.moving).toBe(false);
    expect(view.shake).toEqual({ x: 0, y: 0 });
  });

  it('low power switched on mid-show trims what is already there', () => {
    const fx = make();
    run(fx, 100);
    fx.handle(saved);
    fx.configure({ lowPower: true });
    expect(fx.view().flakes.length).toBeLessThanOrEqual(LOW_POWER_LIMITS.snow);
    expect(fx.view().pieces.length).toBeLessThanOrEqual(LOW_POWER_LIMITS.confetti);
  });

  it('reduced motion: no snow, confetti or shake, and walkers that stand still; a disaster is a soft tint only', () => {
    const fx = make({ reducedMotion: true });
    fx.handle(saved);
    fx.handle(built);
    fx.handle(struck);
    fx.setScene(scene([wish('a', { station: 1 })]));
    fx.tick(16);
    const view = fx.view();
    expect([view.flakes, view.pieces].map((a) => a.length)).toEqual([0, 0]);
    expect(view.walkers).toHaveLength(1);
    expect(view.walkers[0]?.moving).toBe(false);
    expect(view.shake).toEqual({ x: 0, y: 0 });
    expect(view.flash).toBeGreaterThan(0);
    expect(view.flash).toBeLessThanOrEqual(REDUCED_LIMITS.flash);
  });
});

describe('time', () => {
  it('a long gap (a hidden tab) moves things by at most one capped step', () => {
    const a = make();
    const b = make();
    a.tick(MAX_STEP_MS);
    b.tick(600_000);
    expect(b.view().flakes).toEqual(a.view().flakes);
  });
});

describe('the disaster takeover', () => {
  it('starts with the disaster and who played it, and says no one for a button or the Grinch', () => {
    const fx = make();
    expect(fx.view().takeover).toBeNull();
    fx.handle({ type: 'disasterStruck', disaster: 'elfFlu', by: 'p1' });
    expect(fx.view().takeover).toMatchObject({
      disaster: 'elfFlu',
      by: 'p1',
      totalMs: TAKEOVER_MS,
    });
    run(fx, TAKEOVER_MS + 100);
    fx.handle(blizzard);
    expect(fx.view().takeover).toMatchObject({ disaster: 'blizzard', by: null });
  });

  it('clears by itself after about three seconds', () => {
    const fx = make();
    fx.handle(struck);
    run(fx, TAKEOVER_MS - 100);
    expect(fx.view().takeover).not.toBeNull();
    run(fx, 200);
    expect(fx.view().takeover).toBeNull();
    expect(TAKEOVER_MS).toBeGreaterThanOrEqual(2500);
    expect(TAKEOVER_MS).toBeLessThanOrEqual(3500);
  });

  it('queues two disasters close together: one at a time, never overlapping, in order', () => {
    const fx = make();
    fx.handle(struck);
    fx.handle(blizzard);
    expect(fx.view().takeover?.disaster).toBe('conveyorJam');
    expect(fx.view().takeoversWaiting).toBe(1);
    run(fx, TAKEOVER_MS - 100);
    expect(fx.view().takeover?.disaster).toBe('conveyorJam');
    run(fx, 200);
    expect(fx.view().takeover?.disaster).toBe('blizzard');
    expect(fx.view().takeover?.leftMs).toBeGreaterThan(TAKEOVER_MS - 400);
    expect(fx.view().takeoversWaiting).toBe(0);
    run(fx, TAKEOVER_MS);
    expect(fx.view().takeover).toBeNull();
  });

  it('numbers each takeover, so the same disaster twice is still two', () => {
    const fx = make();
    fx.handle(struck);
    const first = fx.view().takeover?.id;
    run(fx, TAKEOVER_MS + 100);
    fx.handle(struck);
    expect(fx.view().takeover?.id).not.toBe(first);
  });

  it('keeps at most a few waiting, dropping the oldest', () => {
    const fx = make();
    for (let i = 0; i < TAKEOVER_WAITING_LIMIT + 4; i += 1) fx.handle(struck);
    expect(fx.view().takeoversWaiting).toBe(TAKEOVER_WAITING_LIMIT);
  });

  it.each([
    ['reduced motion', { reducedMotion: true }, REDUCED_LIMITS],
    ['low power', { lowPower: true }, LOW_POWER_LIMITS],
    ['effects off', { effects: false }, null],
  ])('still shows, and still clears, with %s', (_name, settings, limits) => {
    const fx = make(settings);
    fx.handle(struck);
    expect(fx.view().takeover?.disaster).toBe('conveyorJam');
    run(fx, 500);
    expect(fx.view().takeover).not.toBeNull();
    run(fx, TAKEOVER_MS);
    expect(fx.view().takeover).toBeNull();
    if (limits !== null) expect(limits.takeoverMotion).toBe(false);
  });

  it('moves only at full strength', () => {
    expect(FULL_LIMITS.takeoverMotion).toBe(true);
    expect(LOW_POWER_LIMITS.takeoverMotion).toBe(false);
    expect(REDUCED_LIMITS.takeoverMotion).toBe(false);
  });

  it('is not taken away by switching effects off while it shows', () => {
    const fx = make();
    fx.handle(struck);
    fx.configure({ effects: false });
    expect(fx.view().takeover).not.toBeNull();
  });
});
