import { describe, expect, it } from 'vitest';
import { Forecast, type Content, type GameState } from '../contracts';
import { createGame, forecast, step } from './index';
import { compareLabels } from './forecast';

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
  reindeer: [
    { id: 'dasher', name: 'Dasher', strength: 1, guidesThroughFog: false },
    { id: 'blitzen', name: 'Blitzen', strength: 1.5, guidesThroughFog: false },
    { id: 'rudolph', name: 'Rudolph', strength: 1, guidesThroughFog: true },
  ],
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
    firstDay: 1,
    christmasEveDay: 24,
    startStockPerPart: 500,
    stockLowThreshold: 50,
    startWishesPerToyAndRegion: 60,
    wishRushOrders: 0,
    wishRushWishes: 0,
    energyDrainPerDay: 0.04,
    overtimeRateBoost: 1.5,
    overtimeDrainMultiplier: 2,
    fogCapacityLoss: 0.25,
  },
};

const DAY = 24 * 60;
const EVE = 23 * DAY;

const wish = (id: string, toyId: string): GameState['audienceWishes'][number] => ({
  id,
  playerId: 'p1',
  toyId,
  cityId: 'denver',
  stage: 'queued',
  station: null,
  progress: 0,
});

function game(seed = 1): GameState {
  return { ...createGame(fixture, seed), phase: 'running' };
}

const worldTotal = (s: GameState) => s.worldDemand.reduce((sum, e) => sum + e.count, 0);
const demandOf = (s: GameState, toyId: string) =>
  s.worldDemand.filter((e) => e.toyId === toyId).reduce((sum, e) => sum + e.count, 0);

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

describe('forecast: the result', () => {
  it('fits the Forecast contract, and is 100 with nothing short when the workshop copes', () => {
    const result = forecast(game());
    expect(Forecast.parse(result)).toEqual(result);
    expect(result).toEqual({ readiness: 100, shortfalls: [] });
  });

  it('counts the audience wishes with the world demand', () => {
    const state = { ...game(), audienceWishes: [wish('w1', 'train'), wish('w2', 'drone')] };
    expect(forecast(state).readiness).toBe(100);
    const stuck = {
      ...state,
      stations: state.stations.map((s) => ({ ...s, offlineUntilMinute: EVE * 2 })),
    };
    const total = worldTotal(state) + 2;
    expect(forecast(stuck).readiness).toBe(0);
    expect(forecast(stuck).shortfalls.reduce((sum, s) => sum + s.wishes, 0)).toBe(total);
  });
});

describe('forecast: it never mutates its input', () => {
  it('leaves a deeply frozen state, and a copy of it, exactly as it was', () => {
    const state = {
      ...game(4),
      audienceWishes: [wish('w1', 'train')],
      fogThreat: true,
    };
    const before = structuredClone(state);
    expect(() => forecast(deepFreeze(state))).not.toThrow();
    expect(state).toEqual(before);
  });
});

describe('forecast: it equals the real outcome', () => {
  /** What the game really ends at: stepped to Christmas Eve, read off its own counters. */
  function real(state: GameState, total: number): number {
    const end = step(state, Math.max(0, EVE - state.minute)).state;
    return (end.wrapped / total) * 100;
  }

  const crowded = (seed: number): GameState => ({
    ...game(seed),
    audienceWishes: [wish('w1', 'train'), wish('w2', 'drone'), wish('w3', 'drone')],
  });

  it.each([1, 2, 3])('for seed %i, from the start', (seed) => {
    const state = crowded(seed);
    const total = worldTotal(state) + 3;
    expect(forecast(state).readiness).toBe(real(state, total));
  });

  it('from the middle of the game, and after a disaster', () => {
    const state = crowded(5);
    const total = worldTotal(state) + 3;
    const middle = step(state, 77).state;
    expect(forecast(middle).readiness).toBe(real(state, total));

    const hit = {
      ...middle,
      stations: middle.stations.map((s) =>
        s.id === 'woodshop' ? { ...s, offlineUntilMinute: EVE * 2 } : s,
      ),
    };
    const outcome = real(hit, total);
    expect(outcome).toBeLessThan(100);
    expect(forecast(hit).readiness).toBe(outcome);
  });

  it('is the same however the minutes before it were split', () => {
    const state = crowded(6);
    const split = step(step(state, 333).state, 5 * DAY).state;
    const whole = step(state, 333 + 5 * DAY).state;
    expect(forecast(split)).toEqual(forecast(whole));
  });

  it('takes the sleigh into account: what the reindeer on duty cannot carry is not ready', () => {
    const state = crowded(7);
    const total = worldTotal(state) + 3;
    const short: GameState = {
      ...state,
      reindeer: state.reindeer.map((r) => (r.id === 'blitzen' ? { ...r, status: 'missing' } : r)),
    };
    expect(forecast(short).readiness).toBe((Math.round((2 / 3.5) * total) / total) * 100);
  });

  it('is the same on Christmas Eve itself, and after it', () => {
    const state = crowded(8);
    const eve = step(state, EVE).state;
    expect(forecast(eve)).toEqual(forecast(state));
    expect(forecast(step(eve, DAY).state).readiness).toBeGreaterThanOrEqual(0);
  });
});

describe('forecast: shortfalls name the bottleneck', () => {
  it('a station: an offline woodshop strands every train at it', () => {
    const state = game(2);
    const offline = {
      ...state,
      stations: state.stations.map((s) =>
        s.id === 'woodshop' ? { ...s, offlineUntilMinute: EVE * 2 } : s,
      ),
    };
    const trains = demandOf(state, 'train');
    const result = forecast(offline);
    expect(result.shortfalls).toEqual([{ kind: 'station', station: 'woodshop', wishes: trains }]);
    expect(result.readiness).toBeCloseTo((demandOf(state, 'drone') / worldTotal(state)) * 100, 9);
  });

  it('a part: no paint and no reorder strands the trains, and the shortfall says paint', () => {
    const state = game(3);
    const dry = { ...state, inventory: { ...state.inventory, paint: 0 } };
    const result = forecast(dry);
    expect(result.shortfalls).toEqual([
      { kind: 'part', part: 'paint', wishes: demandOf(state, 'train') },
    ]);
  });

  it('a part: a reorder that lands in time clears the shortfall', () => {
    const state = game(3);
    const dry = {
      ...state,
      inventory: { ...state.inventory, paint: 0 },
      pendingReorders: [{ part: 'paint' as const, quantity: 500, arrivesAtMinute: 2 * DAY }],
    };
    expect(forecast(dry)).toEqual({ readiness: 100, shortfalls: [] });
  });

  it('a reindeer: a missing Blitzen is named, and the stranded wishes add up', () => {
    const state = game(4);
    const short: GameState = {
      ...state,
      reindeer: state.reindeer.map((r) => (r.id === 'blitzen' ? { ...r, status: 'missing' } : r)),
    };
    const total = worldTotal(state);
    const result = forecast(short);
    expect(result.shortfalls).toEqual([
      { kind: 'reindeer', reindeerId: 'blitzen', wishes: total - Math.round((2 / 3.5) * total) },
    ]);
  });

  it('a reindeer: fog without Rudolph on duty strands everything and names Rudolph', () => {
    const state = game(4);
    const fog: GameState = {
      ...state,
      fogThreat: true,
      reindeer: state.reindeer.map((r) => (r.id === 'rudolph' ? { ...r, status: 'missing' } : r)),
    };
    const result = forecast(fog);
    expect(result.readiness).toBe(0);
    expect(result.shortfalls).toEqual([
      { kind: 'reindeer', reindeerId: 'rudolph', wishes: worldTotal(state) },
    ]);
    // With Rudolph on duty the fog is led through, slowly: the sleigh takes a quarter fewer.
    const led = forecast({ ...state, fogThreat: true });
    expect(led.readiness).toBeCloseTo(75, 0);
    expect(led.shortfalls).toEqual([
      {
        kind: 'reindeer',
        reindeerId: 'rudolph',
        wishes: worldTotal(state) - Math.round(worldTotal(state) * 0.75),
      },
    ]);
    // Cleared, the flight is clear.
    expect(forecast(state).readiness).toBe(100);
  });

  it('lists the largest first, and every stranded wish exactly once', () => {
    const state = game(9);
    const hurt: GameState = {
      ...state,
      inventory: { ...state.inventory, plastic: 0 },
      stations: state.stations.map((s) =>
        s.id === 'woodshop' ? { ...s, offlineUntilMinute: EVE * 2 } : s,
      ),
      reindeer: state.reindeer.map((r) => (r.id === 'dasher' ? { ...r, status: 'missing' } : r)),
    };
    const result = forecast(hurt);
    const sizes = result.shortfalls.map((s) => s.wishes);
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
    expect(result.shortfalls.map((s) => s.kind).sort()).toEqual(['part', 'station']);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(
      Math.round(worldTotal(state) * (1 - result.readiness / 100)),
    );
  });
  it('breaks a tie between equal shortfalls by code unit, not by the host locale', () => {
    // A locale puts "a" before "Z"; code units put "Z" first, on every host.
    expect(compareLabels('station:Z', 'station:a')).toBe(-1);
    expect(compareLabels('station:a', 'station:Z')).toBe(1);
    expect(compareLabels('part:wood', 'part:wood')).toBe(0);
  });
});
