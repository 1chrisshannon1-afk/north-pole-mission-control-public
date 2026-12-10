import { describe, expect, it } from 'vitest';
import { GameEvent, type City, type Content, type GameState } from '../contracts';
import { apply, createGame, forecast, isRejected } from './index';
import { sleighRoute } from './sleigh';

// sim-core may import only the contracts, so these tests build a small workshop of their own.
const fixture: Content = {
  toys: [{ id: 'train', name: 'Train', emoji: 't', parts: { wood: 1 }, route: ['woodshop'] }],
  stations: [{ id: 'woodshop', name: 'Woodshop', baseRate: 6 }],
  teams: [{ id: 'jingle', name: 'Jingle', skill: 1, station: 'woodshop' }],
  reindeer: [
    { id: 'dasher', name: 'Dasher', strength: 1, guidesThroughFog: false },
    { id: 'blitzen', name: 'Blitzen', strength: 2, guidesThroughFog: false },
    { id: 'rudolph', name: 'Rudolph', strength: 1, guidesThroughFog: true },
  ],
  cities: [
    { id: 'honolulu', name: 'Honolulu', region: 'oceania', latitude: 21, longitude: -157.9 },
    { id: 'london', name: 'London', region: 'europe', latitude: 51.5, longitude: -0.1 },
    { id: 'auckland', name: 'Auckland', region: 'oceania', latitude: -36.9, longitude: 174.8 },
    { id: 'tokyo', name: 'Tokyo', region: 'asia', latitude: 35.7, longitude: 139.7 },
    { id: 'denver', name: 'Denver', region: 'americas', latitude: 39.7, longitude: -105 },
  ],
  disasters: [
    {
      id: 'blitzenMissing',
      name: 'Blitzen is missing',
      headline: 'Blitzen',
      line: 'Blitzen',
      effect: { kind: 'reindeerMissing', reindeerId: 'blitzen' },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
  ],
  elfNames: { first: ['Jingle'], second: ['Toes'] },
  tuning: {
    firstDay: 1,
    christmasEveDay: 24,
    startStockPerPart: 500,
    startWishesPerToyAndRegion: 60,
    wishRushOrders: 0,
    wishRushWishes: 0,
    savedReadinessPercent: 90,
    justSavedReadinessPercent: 70,
    stockLowThreshold: 50,
    energyDrainPerDay: 0.04,
    overtimeRateBoost: 1.5,
    overtimeDrainMultiplier: 2,
    fogCapacityLoss: 0.25,
  },
};

type Wish = GameState['audienceWishes'][number];
const wrappedWish = (id: string, cityId: string): Wish => ({
  id,
  playerId: `p-${id}`,
  toyId: 'train',
  cityId,
  stage: 'wrapped',
  station: null,
  progress: 1,
});

/** Christmas Eve with exactly `world` wrapped world wishes and the given audience wishes, all built. */
function eve(world: number, audience: Wish[] = []): GameState {
  return {
    ...createGame(fixture, 1),
    phase: 'christmasEve',
    minute: 23 * 24 * 60,
    worldDemand: [],
    worldWork: [],
    worldWrapped: world === 0 ? [] : [{ toyId: 'train', region: 'asia', count: world }],
    audienceWishes: audience,
  };
}

function launch(state: GameState) {
  const result = apply(state, { type: 'launch' });
  if (isRejected(result)) throw new Error(`Rejected: ${result.reason}`);
  result.events.forEach((event) => GameEvent.parse(event));
  return result;
}

const outcomes = (events: GameEvent[]) => events.filter((e) => e.type === 'christmasOutcome');

describe('sleigh capacity', () => {
  it('carries every wrapped wish with the whole team on duty', () => {
    const { state, events } = launch(eve(100));
    expect(state.delivered).toBe(100);
    expect(state.worldWrapped).toEqual([]);
    expect(outcomes(events)).toEqual([
      { type: 'christmasOutcome', outcome: 'saved', delivered: 100, total: 100, readiness: 100 },
    ]);
  });

  it('carries less when a reindeer is missing, in proportion to its strength', () => {
    const start = eve(100);
    const missing: GameState = {
      ...start,
      reindeer: start.reindeer.map((r) => (r.id === 'blitzen' ? { ...r, status: 'missing' } : r)),
    };
    const full = launch(start).state.delivered;
    const { state, events } = launch(missing);
    // Blitzen is 2 of the team's 4 strength.
    expect(state.delivered).toBe(50);
    expect(state.delivered).toBeLessThan(full);
    expect(state.worldWrapped).toEqual([{ toyId: 'train', region: 'asia', count: 50 }]);
    expect(outcomes(events)).toMatchObject([{ outcome: 'cancelled', delivered: 50, total: 100 }]);
  });

  it('carries nothing in fog without a reindeer that guides through it, and all with one', () => {
    const start = { ...eve(100), fogThreat: true };
    const lost: GameState = {
      ...start,
      reindeer: start.reindeer.map((r) => (r.id === 'rudolph' ? { ...r, status: 'missing' } : r)),
    };
    expect(launch(lost).state.delivered).toBe(0);
    // Rudolph leads the sleigh through, slowly: a quarter of the wishes stay behind.
    expect(launch(start).state.delivered).toBe(75);
    expect(launch({ ...start, fogThreat: false }).state.delivered).toBe(100);
  });

  it('takes the audience wishes before the world ones when seats are short', () => {
    const start = eve(100, [wrappedWish('a', 'denver'), wrappedWish('b', 'london')]);
    const half: GameState = {
      ...start,
      reindeer: start.reindeer.map((r) => (r.id === 'blitzen' ? { ...r, status: 'missing' } : r)),
    };
    const { state } = launch(half);
    expect(state.audienceWishes.map((w) => w.stage)).toEqual(['delivered', 'delivered']);
    expect(state.delivered).toBe(51);
  });

  it('leaves an audience wish that is not wrapped where it is', () => {
    const waiting: Wish = { ...wrappedWish('c', 'denver'), stage: 'building', station: 'woodshop' };
    const { state } = launch(eve(10, [waiting]));
    expect(state.audienceWishes[0]).toEqual(waiting);
  });

  it('matches what the forecast promised on Christmas Eve', () => {
    const start = eve(60, [wrappedWish('a', 'denver')]);
    const missing: GameState = {
      ...start,
      reindeer: start.reindeer.map((r) => (r.id === 'dasher' ? { ...r, status: 'missing' } : r)),
    };
    const promised = forecast(missing).readiness;
    const [outcome] = outcomes(launch(missing).events);
    expect(outcome?.type === 'christmasOutcome' && outcome.readiness).toBeCloseTo(promised, 6);
  });
});

describe('the route', () => {
  it('follows midnight westward from the date line, east to west', () => {
    const cities = launch(eve(10)).events.flatMap((e) =>
      e.type === 'cityDelivered' ? [e.cityId] : [],
    );
    expect(cities).toEqual(['auckland', 'tokyo', 'london', 'denver', 'honolulu']);
  });

  it('delivers audience wishes to Colorado places on the route, between the east coast and Honolulu', () => {
    const colorado = (id: string, longitude: number): City => ({
      id,
      name: id,
      region: 'americas',
      audience: true,
      latitude: 39,
      longitude,
    });
    const start = eve(10, [wrappedWish('a', 'aspen'), wrappedWish('b', 'boulder')]);
    const state: GameState = {
      ...start,
      content: {
        ...start.content,
        cities: [
          ...start.content.cities,
          { id: 'newYork', name: 'New York', region: 'americas', latitude: 40.7, longitude: -74 },
          colorado('boulder', -105.27),
          colorado('aspen', -106.82),
        ],
      },
    };
    const { events } = launch(state);
    const route = events.flatMap((e) => (e.type === 'cityDelivered' ? [e.cityId] : []));
    expect(route).toEqual([
      'auckland',
      'tokyo',
      'london',
      'newYork',
      'denver',
      'boulder',
      'aspen',
      'honolulu',
    ]);
    const delivered = events.filter((e) => e.type === 'cityDelivered');
    expect(delivered.find((e) => e.cityId === 'aspen')?.wishIds).toEqual(['a']);
    expect(delivered.find((e) => e.cityId === 'boulder')?.wishIds).toEqual(['b']);
  });

  it('puts cities on one meridian in id order, and does not change the content', () => {
    const cities = [
      { id: 'b', name: 'B', region: 'x', latitude: 0, longitude: 10 },
      { id: 'a', name: 'A', region: 'x', latitude: 5, longitude: 10 },
      { id: 'c', name: 'C', region: 'x', latitude: 0, longitude: 20 },
    ];
    expect(sleighRoute(cities).map((c) => c.id)).toEqual(['c', 'a', 'b']);
    expect(cities.map((c) => c.id)).toEqual(['b', 'a', 'c']);
  });

  it('delivers an event per city carrying the audience wishes left there', () => {
    const start = eve(0, [
      wrappedWish('a', 'denver'),
      wrappedWish('b', 'tokyo'),
      wrappedWish('c', 'denver'),
    ]);
    const { events } = launch(start);
    const cities = events.filter((e) => e.type === 'cityDelivered');
    expect(cities).toHaveLength(5);
    expect(cities.find((e) => e.cityId === 'denver')?.wishIds).toEqual(['a', 'c']);
    expect(cities.find((e) => e.cityId === 'tokyo')?.wishIds).toEqual(['b']);
    expect(cities.find((e) => e.cityId === 'london')?.wishIds).toEqual([]);
    const gifts = events.filter((e) => e.type === 'giftDelivered');
    expect(gifts).toEqual([
      { type: 'giftDelivered', wishId: 'b', cityId: 'tokyo', playerId: 'p-b' },
      { type: 'giftDelivered', wishId: 'a', cityId: 'denver', playerId: 'p-a' },
      { type: 'giftDelivered', wishId: 'c', cityId: 'denver', playerId: 'p-c' },
    ]);
  });
});

describe('the outcome', () => {
  it('fires exactly once, as the last event, and a second launch is rejected', () => {
    const { state, events } = launch(eve(20));
    expect(outcomes(events)).toHaveLength(1);
    expect(events.at(-1)?.type).toBe('christmasOutcome');
    expect(state.phase).toBe('finale');
    expect(apply(state, { type: 'launch' })).toEqual({ rejected: true, reason: 'notAllowedNow' });
  });

  it('is saved at the tuned share and cancelled below it', () => {
    const start = eve(100);
    const withDelivered = (n: number): GameState => ({
      ...start,
      worldWrapped: [{ toyId: 'train', region: 'asia', count: 100 - n }],
      delivered: n,
    });
    const verdict = (s: GameState) => {
      const [event] = outcomes(launch(s).events);
      return event?.type === 'christmasOutcome' ? event.outcome : undefined;
    };
    // 90 of 100 were already delivered; the sleigh takes the rest.
    expect(verdict(withDelivered(90))).toBe('saved');
    const short: GameState = {
      ...start,
      fogThreat: true,
      reindeer: start.reindeer.map((r) => (r.id === 'rudolph' ? { ...r, status: 'missing' } : r)),
      worldWrapped: [{ toyId: 'train', region: 'asia', count: 11 }],
      delivered: 89,
    };
    expect(verdict(short)).toBe('justSaved');
  });

  it('has three tiers, each at its boundary', () => {
    const start = eve(100);
    const verdict = (n: number) => {
      const s: GameState = {
        ...start,
        worldWrapped: [{ toyId: 'train', region: 'asia', count: 100 - n }],
        delivered: n,
        reindeer: start.reindeer.map((r) => ({ ...r, status: 'missing' as const })),
      };
      const [event] = outcomes(launch(s).events);
      return event?.type === 'christmasOutcome' ? event.outcome : undefined;
    };
    // No reindeer: the sleigh takes nothing more, so these are the deliveries already made.
    expect(verdict(90)).toBe('saved');
    expect(verdict(89)).toBe('justSaved');
    expect(verdict(70)).toBe('justSaved');
    expect(verdict(69)).toBe('cancelled');
  });

  it('does not change the state it was given', () => {
    const start = eve(30, [wrappedWish('a', 'denver')]);
    const copy = structuredClone(start);
    launch(start);
    expect(start).toEqual(copy);
  });

  it('is the same on every run from the same state', () => {
    const start = eve(30, [wrappedWish('a', 'denver')]);
    expect(launch(start)).toEqual(launch(start));
  });
});
