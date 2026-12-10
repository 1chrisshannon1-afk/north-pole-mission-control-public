import { describe, expect, it } from 'vitest';
import {
  GameState,
  PART_IDS,
  type Content,
  type GameEvent,
  type PartId,
  type StationId,
} from '../contracts';
import { createGame, step } from './index';
import { nextRandom } from './random';

// sim-core may import only the contracts, so these tests build a small workshop of their own.
const fixture: Content = {
  toys: [
    {
      id: 'train',
      name: 'Train',
      emoji: 't',
      parts: { wood: 2, paint: 1, wrapping: 1 },
      route: ['woodshop', 'paintShop', 'wrapping', 'qualityCheck'],
    },
    {
      id: 'drone',
      name: 'Drone',
      emoji: 'd',
      parts: { plastic: 2, electronics: 3, wrapping: 1 },
      route: ['electronics', 'wrapping', 'qualityCheck'],
    },
  ],
  stations: [
    { id: 'woodshop', name: 'Woodshop', baseRate: 6 },
    { id: 'electronics', name: 'Electronics', baseRate: 5 },
    { id: 'paintShop', name: 'Paint Shop', baseRate: 5 },
    { id: 'wrapping', name: 'Wrapping', baseRate: 8 },
    { id: 'qualityCheck', name: 'Quality Check', baseRate: 8 },
  ],
  teams: [
    { id: 'jingle', name: 'Jingle', skill: 1, station: 'woodshop' },
    { id: 'tinsel', name: 'Tinsel', skill: 1, station: 'electronics' },
    { id: 'holly', name: 'Holly', skill: 1, station: 'paintShop' },
    { id: 'ginger', name: 'Ginger', skill: 1.2, station: 'wrapping' },
    { id: 'snow', name: 'Snow', skill: 1.2, station: 'qualityCheck' },
  ],
  reindeer: [{ id: 'rudolph', name: 'Rudolph', strength: 1, guidesThroughFog: true }],
  cities: [
    { id: 'denver', name: 'Denver', region: 'americas', latitude: 39.7, longitude: -105 },
    { id: 'oslo', name: 'Oslo', region: 'europe', latitude: 59.9, longitude: 10.7 },
  ],
  disasters: [
    {
      id: 'blizzard',
      name: 'Blizzard',
      headline: 'Blizzard',
      line: 'Blizzard',
      effect: { kind: 'stationOffline', station: 'woodshop', days: 2 },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
  ],
  elfNames: { first: ['Jingle'], second: ['Toes'] },
  tuning: {
    startStockPerPart: 500,
    stockLowThreshold: 50,
    startWishesPerToyAndRegion: 60,
    wishRushOrders: 0,
    wishRushWishes: 0,
    energyDrainPerDay: 0.04,
    overtimeRateBoost: 1.5,
    overtimeDrainMultiplier: 2,
  },
};

const DAY = 24 * 60;
const tuned = (tuning: Record<string, number>): Content => ({
  ...fixture,
  tuning: { ...fixture.tuning, ...tuning },
});
const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

/** A game with the given teams only, the drain off, and plenty of demand: for measuring rates. */
function workshopOf(teams: Content['teams']): GameState {
  return createGame({ ...tuned({ energyDrainPerDay: 0 }), teams }, 1);
}

describe('createGame', () => {
  it('starts on December 1 in the lobby with full stock and the generator in the state', () => {
    const game = createGame(fixture, 42);
    expect(GameState.parse(game)).toEqual(game);
    expect(game.minute).toBe(0);
    expect(game.phase).toBe('lobby');
    for (const part of PART_IDS) expect(game.inventory[part]).toBe(500);
    expect(game.worldDemand).toHaveLength(4);
    for (const entry of game.worldDemand) {
      expect(entry.count).toBeGreaterThanOrEqual(30);
      expect(entry.count).toBeLessThanOrEqual(90);
    }
  });

  it('gives the same game for the same seed, and a different one for another', () => {
    expect(createGame(fixture, 9)).toEqual(createGame(fixture, 9));
    expect(createGame(fixture, 9).worldDemand).not.toEqual(createGame(fixture, 10).worldDemand);
  });

  it('refuses content missing a tuning number', () => {
    expect(() => createGame({ ...fixture, tuning: {} }, 1)).toThrow(/startStockPerPart/);
  });
});

describe('step: determinism', () => {
  const run = (seed: number) => {
    let state = createGame(fixture, seed);
    state = { ...state, audienceWishes: [wish('w1', 'train'), wish('w2', 'drone')] };
    const events: GameEvent[] = [];
    for (const minutes of [1, 7, 60, 0, 600, 3 * DAY, 13]) {
      const result = step(state, minutes);
      state = result.state;
      events.push(...result.events);
    }
    return { state, events };
  };

  it('gives a deep-equal state and the same events for the same seed and steps', () => {
    expect(run(5)).toEqual(run(5));
  });

  it('takes a different course for a different seed', () => {
    expect(run(5).state).not.toEqual(run(6).state);
  });

  it('does not depend on how the minutes are split into steps', () => {
    const game = createGame(fixture, 3);
    const whole = step(game, DAY);
    const first = step(game, 333);
    const second = step(first.state, DAY - 333);
    expect(second.state).toEqual(whole.state);
    expect([...first.events, ...second.events]).toEqual(whole.events);
  });

  it('leaves the state it was given unchanged', () => {
    const game = createGame(fixture, 3);
    const before = structuredClone(game);
    step(game, DAY);
    expect(game).toEqual(before);
  });

  it('refuses a step that is not a whole number of minutes', () => {
    expect(() => step(createGame(fixture, 1), 1.5)).toThrow(RangeError);
    expect(() => step(createGame(fixture, 1), -1)).toThrow(RangeError);
  });
});

function wish(id: string, toyId: string): GameState['audienceWishes'][number] {
  return {
    id,
    playerId: `p-${id}`,
    toyId,
    cityId: 'denver',
    stage: 'queued',
    station: null,
    progress: 0,
  };
}

describe('step: parts and stock (property)', () => {
  /** A randomized case from the test's own seed: low stock, reorders, audience wishes, priority. */
  function randomCase(caseSeed: number): { state: GameState; steps: number[] } {
    let rng = caseSeed >>> 0;
    const draw = (n: number) => {
      const next = nextRandom(rng);
      rng = next.rng;
      return Math.floor(next.value * n);
    };
    const game = createGame(fixture, caseSeed);
    const inventory = Object.fromEntries(PART_IDS.map((p) => [p, draw(80)])) as Record<
      PartId,
      number
    >;
    const pendingReorders = Array.from({ length: draw(4) }, () => ({
      part: PART_IDS[draw(PART_IDS.length)] ?? 'wood',
      quantity: 1 + draw(100),
      arrivesAtMinute: draw(3 * DAY),
    }));
    const audienceWishes = Array.from({ length: draw(6) }, (_, i) =>
      wish(`w${String(i)}`, draw(2) === 0 ? 'train' : 'drone'),
    );
    const priorityToyId = [null, 'train', 'drone'][draw(3)] ?? null;
    const steps = Array.from({ length: 1 + draw(8) }, () => draw(DAY));
    return {
      state: { ...game, inventory, pendingReorders, audienceWishes, priorityToyId },
      steps,
    };
  }

  const worldTotal = (s: GameState) =>
    [...s.worldDemand, ...s.worldWork, ...s.worldWrapped].reduce((n, e) => n + e.count, 0);

  it.each(Array.from({ length: 60 }, (_, i) => i + 1))(
    'case %i: parts used equal toys built × their parts lists, and stock never goes negative',
    (caseSeed) => {
      const { state: start, steps } = randomCase(caseSeed);
      let state: GameState = start;
      const events: GameEvent[] = [];
      for (const minutes of steps) {
        const result = step(state, minutes);
        state = result.state;
        events.push(...result.events);
        expect(() => GameState.parse(state)).not.toThrow();
        for (const part of PART_IDS) expect(state.inventory[part] ?? 0).toBeGreaterThanOrEqual(0);
      }

      const built = ofType(events, 'toyBuilt');
      expect(state.built - start.built).toBe(built.length);
      const toys = new Map(fixture.toys.map((t) => [t.id, t]));
      const arrived = ofType(events, 'reorderArrived');
      for (const part of PART_IDS) {
        const added = arrived.filter((e) => e.part === part).reduce((n, e) => n + e.quantity, 0);
        const used = (start.inventory[part] ?? 0) + added - (state.inventory[part] ?? 0);
        const expected = built.reduce((n, e) => n + (toys.get(e.toyId)?.parts[part] ?? 0), 0);
        expect(used, part).toBe(expected);
      }
      expect(worldTotal(state)).toBe(worldTotal(start));
    },
  );
});

describe('step: the production loop', () => {
  it('works at teams × skill × energy, counting a toy built when it leaves its first station', () => {
    const team = { id: 'a', name: 'A', station: 'woodshop' as StationId };
    // Woodshop makes 6 an hour for one team of skill 1 at full energy.
    expect(step(workshopOf([{ ...team, skill: 1 }]), 600).state.built).toBe(60);
    expect(step(workshopOf([{ ...team, skill: 2 }]), 600).state.built).toBe(120);
    const two = workshopOf([
      { ...team, skill: 1 },
      { ...team, id: 'b', skill: 1 },
    ]);
    expect(step(two, 600).state.built).toBe(120);
    const tired = workshopOf([{ ...team, skill: 1 }]);
    tired.teams = tired.teams.map((t) => ({ ...t, energy: 0.5 }));
    expect(step(tired, 600).state.built).toBe(30);
  });

  it('makes nothing at a station with no team, an offline station, or a team on break', () => {
    expect(step(workshopOf([]), DAY).state.built).toBe(0);

    const offline = workshopOf([{ id: 'a', name: 'A', skill: 1, station: 'woodshop' }]);
    offline.stations = offline.stations.map((st) =>
      st.id === 'woodshop' ? { ...st, offlineUntilMinute: 600 } : st,
    );
    const later = step(offline, 600).state;
    expect(later.built).toBe(0);
    expect(later.stations.find((st) => st.id === 'woodshop')?.offlineUntilMinute).toBeNull();
    expect(step(later, 60).state.built).toBe(6);

    const resting = workshopOf([{ id: 'a', name: 'A', skill: 1, station: 'woodshop' }]);
    resting.teams = resting.teams.map((t) => ({ ...t, onBreakUntilMinute: 60 }));
    expect(step(resting, 60).state.built).toBe(0);
  });

  it('moves every wish through its route in order, and wraps it at the end', () => {
    let state: GameState = { ...createGame(fixture, 2), audienceWishes: [wish('w1', 'train')] };
    const seen: (string | null)[] = [];
    const events: GameEvent[] = [];
    for (let i = 0; i < DAY && state.audienceWishes[0]?.stage !== 'wrapped'; i++) {
      const result = step(state, 1);
      state = result.state;
      events.push(...result.events);
      const where = state.audienceWishes[0]?.station ?? null;
      if (seen.at(-1) !== where) seen.push(where);
    }
    expect(seen).toEqual(['woodshop', 'paintShop', 'wrapping', 'qualityCheck', null]);
    expect(state.audienceWishes[0]).toMatchObject({ stage: 'wrapped', progress: 1 });
    expect(ofType(events, 'wishWrapped')).toEqual([
      { type: 'wishWrapped', wishId: 'w1', playerId: 'p-w1' },
    ]);

    const world = step(createGame(fixture, 2), 600).state;
    expect(world.worldWork.length).toBeGreaterThan(0);
    expect(world.worldWrapped.reduce((n, e) => n + e.count, 0)).toBeGreaterThan(0);
    expect(world.wrapped).toBe(world.worldWrapped.reduce((n, e) => n + e.count, 0));
  });

  it('fast-tracks audience wishes ahead of the world queue', () => {
    const game = createGame(tuned({ startWishesPerToyAndRegion: 1000 }), 4);
    const busy = step(game, DAY).state;
    const withWishes = { ...busy, audienceWishes: [wish('w1', 'train'), wish('w2', 'drone')] };
    // A toy needs about an hour per station when it goes first; the world queue holds hundreds.
    const after = step(withWishes, 5 * 60).state;
    expect(after.audienceWishes.map((w) => w.stage)).toEqual(['wrapped', 'wrapped']);
    expect(after.worldDemand.reduce((n, e) => n + e.count, 0)).toBeGreaterThan(1000);
    expect(after.worldWork.reduce((n, e) => n + e.count, 0)).toBeGreaterThan(0);
  });

  it('builds the priority toy first', () => {
    const game = { ...createGame(fixture, 4), priorityToyId: 'train' };
    // Train and drone start at different stations, so share one first station between them.
    const shared: Content = {
      ...fixture,
      toys: fixture.toys.map((t) =>
        t.id === 'drone' ? { ...t, route: ['woodshop', 'wrapping', 'qualityCheck'] } : t,
      ),
    };
    const built = ofType(step({ ...game, content: shared }, 300).events, 'toyBuilt');
    expect(built.length).toBeGreaterThan(0);
    expect(built.every((e) => e.toyId === 'train')).toBe(true);
  });

  it('drains energy while working, and a break restores it when it ends', () => {
    const day = step(createGame(fixture, 1), DAY).state;
    for (const team of day.teams) expect(team.energy).toBeCloseTo(0.96, 10);

    const resting = {
      ...day,
      teams: day.teams.map((t) => ({ ...t, onBreakUntilMinute: day.minute + 30 })),
    };
    const mid = step(resting, 29).state;
    for (const team of mid.teams) expect(team.energy).toBeCloseTo(0.96, 10);
    const after = step(mid, 1).state;
    for (const team of after.teams) {
      expect(team.onBreakUntilMinute).toBeNull();
      expect(team.energy).toBe(1);
    }
  });

  it('delivers a reorder at its minute and not before', () => {
    const game = {
      ...createGame(fixture, 1),
      teams: [],
      pendingReorders: [{ part: 'paint' as const, quantity: 40, arrivesAtMinute: 100 }],
    };
    const before = step(game, 99);
    expect(before.state.inventory.paint).toBe(500);
    expect(ofType(before.events, 'reorderArrived')).toEqual([]);
    const after = step(before.state, 1);
    expect(after.state.inventory.paint).toBe(540);
    expect(after.state.pendingReorders).toEqual([]);
    expect(after.events).toEqual([{ type: 'reorderArrived', part: 'paint', quantity: 40 }]);
  });

  it('stops a first station that is out of parts, and says once when stock runs low', () => {
    const game = {
      ...createGame(fixture, 1),
      inventory: { ...createGame(fixture, 1).inventory, wood: 120 },
    };
    const { state, events } = step(game, 3 * DAY);
    // Each train uses 2 wood: 60 trains, then the woodshop waits.
    expect(state.inventory.wood).toBe(0);
    expect(ofType(events, 'toyBuilt').filter((e) => e.toyId === 'train')).toHaveLength(60);
    expect(ofType(events, 'stockLow').filter((e) => e.part === 'wood')).toEqual([
      { type: 'stockLow', part: 'wood', remaining: 48 },
    ]);
  });

  it('banks no work at a station with nothing it can work on, however the minutes are split', () => {
    const base = createGame(fixture, 1);
    const dry: GameState = {
      ...base,
      inventory: { ...base.inventory, wood: 0 },
      pendingReorders: [{ part: 'wood' as const, quantity: 40, arrivesAtMinute: 5 * DAY + 3 }],
    };
    const stalled = step(dry, 2 * DAY + 11).state;
    expect(stalled.stations.find((s) => s.id === 'woodshop')?.carry).toBe(0);

    const whole = step(dry, 6 * DAY);
    const parts = [1, 90, 2 * DAY, 3 * DAY + 5, 6 * DAY - (1 + 90 + 2 * DAY + 3 * DAY + 5)];
    let state = dry;
    const events: GameEvent[] = [];
    for (const minutes of parts) {
      const result = step(state, minutes);
      state = result.state;
      events.push(...result.events);
    }
    expect(state).toEqual(whole.state);
    expect(events).toEqual(whole.events);
    // The reorder arrives and the woodshop takes it up again.
    expect(ofType(whole.events, 'reorderArrived')).toHaveLength(1);
    expect(whole.state.inventory.wood).toBe(0);
  });

  it('is exact when every station is idle for days and a team is on break', () => {
    const base = createGame(fixture, 2);
    const idle = {
      ...base,
      worldDemand: [],
      teams: base.teams.map((t, i) => (i === 0 ? { ...t, onBreakUntilMinute: 500 } : t)),
    };
    const whole = step(idle, 10 * DAY).state;
    const split = step(step(idle, 499).state, 10 * DAY - 499).state;
    expect(split).toEqual(whole);
    expect(whole.minute).toBe(10 * DAY);
    // The team on break rested to full at minute 500, and has tired only since.
    expect(whole.teams[0]?.energy).toBeGreaterThan(whole.teams[1]?.energy ?? 1);
    expect(whole.teams[0]?.onBreakUntilMinute).toBeNull();
  });
});
