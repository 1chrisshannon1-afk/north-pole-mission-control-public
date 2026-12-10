import { describe, expect, it } from 'vitest';
import {
  DISASTER_IDS,
  RecoveryAction,
  type Action,
  type Content,
  type DisasterId,
  type GameEvent,
  type GameState,
  type Rejected,
  WORLD_PLAYER,
} from '../contracts';
import { apply, createGame, isRejected, step, type StepResult } from './index';

// sim-core may import only the contracts, so these tests build a small workshop of their own.
const DAY = 24 * 60;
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
  ],
  reindeer: [
    { id: 'rudolph', name: 'Rudolph', strength: 1, guidesThroughFog: true },
    { id: 'blitzen', name: 'Blitzen', strength: 1, guidesThroughFog: false },
  ],
  cities: [
    { id: 'denver', name: 'Denver', region: 'americas', latitude: 39.7, longitude: -105 },
    { id: 'oslo', name: 'Oslo', region: 'europe', latitude: 59.9, longitude: 10.7 },
    { id: 'tokyo', name: 'Tokyo', region: 'asia', latitude: 35.7, longitude: 139.7 },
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
    {
      id: 'elfFlu',
      name: 'Elf flu',
      headline: 'Flu',
      line: 'Flu',
      effect: { kind: 'teamOut', fraction: 0.5 },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
    {
      id: 'glitterShortage',
      name: 'Glitter shortage',
      headline: 'No glitter',
      line: 'No glitter',
      effect: { kind: 'stockZero', part: 'paint' },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
    {
      id: 'blitzenMissing',
      name: 'Blitzen is missing',
      headline: 'Blitzen is missing',
      line: 'Blitzen is missing',
      effect: { kind: 'reindeerMissing', reindeerId: 'blitzen' },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
    {
      id: 'noseFlicker',
      name: 'Nose flickers',
      headline: 'Fog ahead',
      line: 'Fog ahead',
      effect: { kind: 'fogThreat' },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
    {
      id: 'toyCraze',
      name: 'Toy craze',
      headline: 'Craze',
      line: 'Craze',
      effect: { kind: 'extraWishes', toyId: 'drone', count: 300 },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
    {
      id: 'conveyorJam',
      name: 'Conveyor jam',
      headline: 'Jam',
      line: 'Jam',
      effect: { kind: 'stationSlowdown', station: 'wrapping', factor: 0.1 },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
    {
      id: 'ovenBreaks',
      name: 'Oven breaks',
      headline: 'Oven',
      line: 'Oven',
      effect: { kind: 'energyLoss', amount: 0.4 },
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
    reorderDelayDays: 2,
    reorderMaxQuantity: 500,
    cocoaBreakMinutes: 120,
    overtimeMinutes: 480,
    overtimeRateBoost: 1.5,
    overtimeDrainMultiplier: 2,
    savedReadinessPercent: 90,
    justSavedReadinessPercent: 70,
  },
};

/** A game in the running phase. */
function running(patch: Partial<GameState> = {}): GameState {
  return { ...createGame(fixture, 1), phase: 'running', ...patch };
}

function applied(state: GameState, action: Action): StepResult {
  const result = apply(state, action);
  if (isRejected(result)) throw new Error(`Rejected: ${result.reason}`);
  return result;
}

function rejectedWith(state: GameState, action: Action, reason: Rejected['reason']): void {
  const before = structuredClone(state);
  expect(apply(state, action)).toEqual({ rejected: true, reason });
  expect(state).toEqual(before);
}

const teamOf = (s: GameState, id: string) => {
  const team = s.teams.find((t) => t.id === id);
  if (!team) throw new Error(`no team ${id}`);
  return team;
};
const stationOf = (s: GameState, id: string) => {
  const station = s.stations.find((t) => t.id === id);
  if (!station) throw new Error(`no station ${id}`);
  return station;
};
const demandOf = (s: GameState, toyId: string) =>
  s.worldDemand.filter((e) => e.toyId === toyId).reduce((sum, e) => sum + e.count, 0);

const strike = (state: GameState, disaster: DisasterId) =>
  applied(state, { type: 'playDisaster', disaster });

describe('nurseTeam', () => {
  const sick = () =>
    running({
      teams: running().teams.map((t) => (t.id === 'jingle' ? { ...t, outShare: 0.5 } : t)),
    });

  it('brings back the elves of one team and leaves the others as they are', () => {
    const state = sick();
    const { state: next } = applied(state, { type: 'nurseTeam', teamId: 'jingle' });
    expect(teamOf(next, 'jingle').outShare).toBe(0);
    expect(teamOf(next, 'jingle').energy).toBe(teamOf(state, 'jingle').energy);
    expect(next.teams.filter((t) => t.id !== 'jingle')).toEqual(
      state.teams.filter((t) => t.id !== 'jingle'),
    );
  });

  it('refuses a team nobody is out of, and a team that is not there', () => {
    rejectedWith(running(), { type: 'nurseTeam', teamId: 'jingle' }, 'nothingToDo');
    rejectedWith(sick(), { type: 'nurseTeam', teamId: 'nobody' }, 'unknownTarget');
  });

  it('is the fix for an elf flu, wherever the flu lands', () => {
    const flu = strike(running(), 'elfFlu').state;
    const fix = flu.teams.filter((t) => t.outShare > 0);
    expect(fix).toHaveLength(1);
    const { state: next } = applied(flu, { type: 'nurseTeam', teamId: fix[0]?.id ?? '' });
    expect(next.teams.every((t) => t.outShare === 0)).toBe(true);
  });
});

describe('clearFog', () => {
  it('ends the fog threat', () => {
    const state = running({ fogThreat: true });
    expect(applied(state, { type: 'clearFog' }).state.fogThreat).toBe(false);
  });

  it('refuses when there is no fog', () => {
    rejectedWith(running(), { type: 'clearFog' }, 'nothingToDo');
  });

  it("is the fix for Rudolph's nose, and a second one has nothing to do", () => {
    const fog = strike(running(), 'noseFlicker').state;
    expect(fog.fogThreat).toBe(true);
    const clear = applied(fog, { type: 'clearFog' }).state;
    expect(clear.fogThreat).toBe(false);
    rejectedWith(clear, { type: 'clearFog' }, 'nothingToDo');
  });
});

describe('apply, in general', () => {
  it('does not change the state it is given, and logs what it applied', () => {
    const state = running({ minute: 90 });
    const before = structuredClone(state);
    const { state: next } = applied(state, { type: 'prioritize', toyId: 'drone' });
    expect(state).toEqual(before);
    expect(next.log).toEqual([{ minute: 90, action: { type: 'prioritize', toyId: 'drone' } }]);
  });

  it('leaves a rejected action out of the log', () => {
    const state = running();
    rejectedWith(state, { type: 'prioritize', toyId: 'nope' }, 'unknownTarget');
  });

  it('applies nurseTeam and clearFog only while the show is running', () => {
    const state = running({ phase: 'lobby' });
    rejectedWith(state, { type: 'nurseTeam', teamId: 'jingle' }, 'notAllowedNow');
    rejectedWith(state, { type: 'clearFog' }, 'notAllowedNow');
  });

  it('rejects, and never throws on, an action that is not an action', () => {
    const state = running();
    const before = structuredClone(state);
    const bad: unknown[] = [
      null,
      undefined,
      42,
      'overtime',
      {},
      { type: 'nope' },
      { type: 'reorder', part: 'wood', quantity: 0 },
      { type: 'reorder', part: 'wood', quantity: 1.5 },
      { type: 'reorder', part: 'gold', quantity: 5 },
      { type: 'cocoaBreak' },
      { type: 'cocoaBreak', teamId: 'jingle', extra: true },
    ];
    for (const action of bad) {
      expect(apply(state, action as Action)).toEqual({ rejected: true, reason: 'unknownTarget' });
    }
    expect(state).toEqual(before);
  });

  it('refuses every recovery action, wish and disaster outside the running phase', () => {
    const actions: Action[] = [
      { type: 'assignTeam', teamId: 'jingle', station: 'paintShop' },
      { type: 'cocoaBreak', teamId: 'jingle' },
      { type: 'reorder', part: 'wood', quantity: 10 },
      { type: 'searchParty', reindeerId: 'blitzen' },
      { type: 'overtime', teamId: 'jingle' },
      { type: 'prioritize', toyId: 'drone' },
      { type: 'repair', station: 'woodshop' },
      { type: 'addWish', playerId: 'p1', toyId: 'drone', cityId: 'denver' },
      { type: 'playDisaster', disaster: 'blizzard' },
    ];
    for (const phase of ['lobby', 'christmasEve', 'finale'] as const) {
      for (const action of actions) rejectedWith(running({ phase }), action, 'notAllowedNow');
    }
  });
});

describe('assignTeam', () => {
  it('moves the team to the station', () => {
    const { state } = applied(running(), {
      type: 'assignTeam',
      teamId: 'jingle',
      station: 'paintShop',
    });
    expect(teamOf(state, 'jingle').station).toBe('paintShop');
  });

  it('rejects an unknown team or station, and a team already there', () => {
    const s = running();
    rejectedWith(s, { type: 'assignTeam', teamId: 'nobody', station: 'woodshop' }, 'unknownTarget');
    rejectedWith(
      s,
      { type: 'assignTeam', teamId: 'jingle', station: 'dollsAndPlush' },
      'unknownTarget',
    );
    rejectedWith(s, { type: 'assignTeam', teamId: 'jingle', station: 'woodshop' }, 'nothingToDo');
  });
});

describe('cocoaBreak', () => {
  const tired = () => {
    const s = running();
    teamOf(s, 'jingle').energy = 0.3;
    return s;
  };

  it('puts the team on break, which then restores its energy', () => {
    const { state } = applied(tired(), { type: 'cocoaBreak', teamId: 'jingle' });
    expect(teamOf(state, 'jingle').onBreakUntilMinute).toBe(120);
    const later = step(state, 120).state;
    expect(teamOf(later, 'jingle').onBreakUntilMinute).toBeNull();
    expect(teamOf(later, 'jingle').energy).toBe(1);
  });

  it('makes nothing while the team is on break', () => {
    const { state } = applied(tired(), { type: 'cocoaBreak', teamId: 'jingle' });
    const atWoodshop = (events: GameEvent[]) =>
      events.filter((e) => e.type === 'toyBuilt' && e.station === 'woodshop').length;
    expect(atWoodshop(step(tired(), 60).events)).toBeGreaterThan(0);
    expect(atWoodshop(step(state, 60).events)).toBe(0);
  });

  it('ends overtime', () => {
    const s = tired();
    teamOf(s, 'jingle').overtimeUntilMinute = 400;
    const { state } = applied(s, { type: 'cocoaBreak', teamId: 'jingle' });
    expect(teamOf(state, 'jingle').overtimeUntilMinute).toBeNull();
  });

  it('rejects an unknown team, a team already on break and a team with nothing to recover', () => {
    rejectedWith(tired(), { type: 'cocoaBreak', teamId: 'nobody' }, 'unknownTarget');
    const onBreak = applied(tired(), { type: 'cocoaBreak', teamId: 'jingle' }).state;
    rejectedWith(onBreak, { type: 'cocoaBreak', teamId: 'jingle' }, 'nothingToDo');
    rejectedWith(running(), { type: 'cocoaBreak', teamId: 'jingle' }, 'nothingToDo');
  });
});

describe('reorder', () => {
  it('queues the parts to arrive two days later', () => {
    const { state } = applied(running({ minute: 100 }), {
      type: 'reorder',
      part: 'paint',
      quantity: 40,
    });
    expect(state.pendingReorders).toEqual([
      { part: 'paint', quantity: 40, arrivesAtMinute: 100 + 2 * DAY },
    ]);
    expect(state.inventory.paint).toBe(500);
  });

  it('delivers the parts when the time comes', () => {
    const start = running();
    start.inventory.paint = 0;
    const { state } = applied(start, { type: 'reorder', part: 'paint', quantity: 40 });
    const result = step(state, 2 * DAY);
    expect(result.state.inventory.paint).toBe(40);
    expect(result.events).toContainEqual({ type: 'reorderArrived', part: 'paint', quantity: 40 });
  });

  it('rejects more than one order may hold', () => {
    rejectedWith(running(), { type: 'reorder', part: 'wood', quantity: 501 }, 'limitReached');
  });
});

describe('searchParty', () => {
  const lost = () => {
    const s = running();
    const deer = s.reindeer.find((r) => r.id === 'blitzen');
    if (deer) deer.status = 'missing';
    return s;
  };

  it('finds a missing reindeer and says so', () => {
    const { state, events } = applied(lost(), { type: 'searchParty', reindeerId: 'blitzen' });
    expect(state.reindeer.find((r) => r.id === 'blitzen')?.status).toBe('onDuty');
    expect(events).toEqual([{ type: 'reindeerFound', reindeerId: 'blitzen' }]);
  });

  it('rejects an unknown reindeer and one that is not missing', () => {
    rejectedWith(lost(), { type: 'searchParty', reindeerId: 'dasher' }, 'unknownTarget');
    rejectedWith(running(), { type: 'searchParty', reindeerId: 'blitzen' }, 'nothingToDo');
  });
});

describe('overtime', () => {
  it('sets the team working faster for eight hours, and tiring faster', () => {
    const base = running();
    const { state } = applied(base, { type: 'overtime', teamId: 'jingle' });
    expect(teamOf(state, 'jingle').overtimeUntilMinute).toBe(480);

    const normal = step(base, 60).state;
    const boosted = step(state, 60).state;
    expect(teamOf(boosted, 'jingle').energy).toBeLessThan(teamOf(normal, 'jingle').energy);
    expect(1 - teamOf(boosted, 'jingle').energy).toBeCloseTo(
      2 * (1 - teamOf(normal, 'jingle').energy),
    );
    expect(boosted.built).toBeGreaterThan(normal.built);
  });

  it('ends on time', () => {
    const { state } = applied(running(), { type: 'overtime', teamId: 'jingle' });
    expect(teamOf(step(state, 480).state, 'jingle').overtimeUntilMinute).toBeNull();
  });

  it('rejects an unknown team, a team on break and a team already on overtime', () => {
    rejectedWith(running(), { type: 'overtime', teamId: 'nobody' }, 'unknownTarget');
    const s = running();
    teamOf(s, 'jingle').onBreakUntilMinute = 50;
    rejectedWith(s, { type: 'overtime', teamId: 'jingle' }, 'notAllowedNow');
    const on = applied(running(), { type: 'overtime', teamId: 'jingle' }).state;
    rejectedWith(on, { type: 'overtime', teamId: 'jingle' }, 'nothingToDo');
  });
});

describe('prioritize', () => {
  it('gives a toy priority', () => {
    const { state } = applied(running(), { type: 'prioritize', toyId: 'drone' });
    expect(state.priorityToyId).toBe('drone');
  });

  it('rejects an unknown toy and the toy that already has priority', () => {
    rejectedWith(running(), { type: 'prioritize', toyId: 'nope' }, 'unknownTarget');
    rejectedWith(
      running({ priorityToyId: 'drone' }),
      { type: 'prioritize', toyId: 'drone' },
      'nothingToDo',
    );
  });
});

describe('repair', () => {
  it('brings an offline station back', () => {
    const s = running();
    stationOf(s, 'woodshop').offlineUntilMinute = 2 * DAY;
    const { state } = applied(s, { type: 'repair', station: 'woodshop' });
    expect(stationOf(state, 'woodshop').offlineUntilMinute).toBeNull();
  });

  it('clears a jam', () => {
    const s = running();
    stationOf(s, 'wrapping').speedFactor = 0.1;
    const { state } = applied(s, { type: 'repair', station: 'wrapping' });
    expect(stationOf(state, 'wrapping').speedFactor).toBe(1);
  });

  it('rejects an unknown station and one that is not broken', () => {
    rejectedWith(running(), { type: 'repair', station: 'dollsAndPlush' }, 'unknownTarget');
    rejectedWith(running(), { type: 'repair', station: 'woodshop' }, 'nothingToDo');
  });
});

describe('addWish', () => {
  const wish = { type: 'addWish', playerId: 'p1', toyId: 'drone', cityId: 'denver' } as const;

  it('adds a queued wish with its own id', () => {
    const first = applied(running(), wish).state;
    const second = applied(first, { ...wish, playerId: 'p2' }).state;
    expect(first.audienceWishes).toEqual([
      {
        id: 'wish-1',
        playerId: 'p1',
        toyId: 'drone',
        cityId: 'denver',
        stage: 'queued',
        station: null,
        progress: 0,
      },
    ]);
    expect(second.audienceWishes.map((w) => w.id)).toEqual(['wish-1', 'wish-2']);
  });

  it('orders more of the toy in its region for the room’s first wishes, never the world’s', () => {
    const rushing = running();
    rushing.content = {
      ...rushing.content,
      tuning: { ...rushing.content.tuning, wishRushOrders: 10, wishRushWishes: 2 },
    };
    const demand = (s: GameState) =>
      s.worldDemand.find((d) => d.toyId === 'drone' && d.region === 'americas')?.count ?? 0;
    const start = demand(rushing);
    const world = applied(rushing, { ...wish, playerId: WORLD_PLAYER }).state;
    expect(demand(world)).toBe(start);
    const one = applied(world, wish).state;
    expect(demand(one)).toBe(start + 10);
    const two = applied(one, { ...wish, playerId: 'p2' }).state;
    expect(demand(two)).toBe(start + 20);
    // The third wish from the room is past the limit: it adds only itself.
    const three = applied(two, { ...wish, playerId: 'p3' }).state;
    expect(demand(three)).toBe(start + 20);
  });

  it('rejects an unknown toy or city', () => {
    rejectedWith(running(), { ...wish, toyId: 'nope' }, 'unknownTarget');
    rejectedWith(running(), { ...wish, cityId: 'atlantis' }, 'unknownTarget');
  });
});

describe('setSpeed, pause and launch', () => {
  it('sets the speed, and rejects the speed already set', () => {
    const { state } = applied(running(), { type: 'setSpeed', speed: 10 });
    expect(state.speed).toBe(10);
    rejectedWith(state, { type: 'setSpeed', speed: 10 }, 'nothingToDo');
  });

  it('pauses and resumes, and rejects no change', () => {
    const { state } = applied(running(), { type: 'pause', paused: true });
    expect(state.paused).toBe(true);
    rejectedWith(state, { type: 'pause', paused: true }, 'nothingToDo');
    expect(applied(state, { type: 'pause', paused: false }).state.paused).toBe(false);
  });

  it('launches on Christmas Eve only', () => {
    const eve = running({ phase: 'christmasEve' });
    expect(applied(eve, { type: 'launch' }).state.log).toHaveLength(1);
    rejectedWith(running(), { type: 'launch' }, 'notAllowedNow');
  });
});

describe('every recovery action', () => {
  it('has a test of its effect above, and the list here is the whole contract', () => {
    expect(RecoveryAction.options.map((o) => o.shape.type.value).sort()).toEqual(
      [
        'assignTeam',
        'clearFog',
        'cocoaBreak',
        'nurseTeam',
        'overtime',
        'prioritize',
        'reorder',
        'repair',
        'searchParty',
      ].sort(),
    );
  });
});

describe('disasters, against the spec table', () => {
  const play = (state: GameState, disaster: DisasterId) =>
    applied(state, { type: 'playDisaster', disaster });

  it('has a card for each disaster of the spec', () => {
    expect(fixture.disasters.map((d) => d.id).sort()).toEqual([...DISASTER_IDS].sort());
  });

  it('every disaster is recorded and announced', () => {
    for (const id of DISASTER_IDS) {
      const { state, events } = play(running(), id);
      expect(state.lastDisaster).toBe(id);
      expect(events).toContainEqual({ type: 'disasterStruck', disaster: id });
    }
  });

  it('names the phone that played the card on the event, and no one otherwise', () => {
    const { events } = applied(running(), {
      type: 'playDisaster',
      disaster: 'elfFlu',
      playerId: 'p1',
    });
    expect(events).toContainEqual({ type: 'disasterStruck', disaster: 'elfFlu', by: 'p1' });
  });

  it('Blizzard on the Woodshop: the station is offline for two days, then back', () => {
    const { state } = play(running({ minute: 100 }), 'blizzard');
    expect(stationOf(state, 'woodshop').offlineUntilMinute).toBe(100 + 2 * DAY);
    expect(stationOf(step(state, 2 * DAY - 1).state, 'woodshop').offlineUntilMinute).not.toBeNull();
    expect(stationOf(step(state, 2 * DAY).state, 'woodshop').offlineUntilMinute).toBeNull();
    // Nothing else stops.
    expect(stationOf(state, 'paintShop').offlineUntilMinute).toBeNull();
  });

  it('Blizzard: a repair resolves it', () => {
    const { state } = play(running(), 'blizzard');
    const fixed = applied(state, { type: 'repair', station: 'woodshop' }).state;
    expect(stationOf(fixed, 'woodshop').offlineUntilMinute).toBeNull();
  });

  it('Elf flu: half of one team is out, chosen by the seeded generator, and a break cures it', () => {
    const { state } = play(running(), 'elfFlu');
    const sick = state.teams.filter((t) => t.outShare > 0);
    expect(sick).toHaveLength(1);
    expect(sick[0]?.outShare).toBe(0.5);

    const again = play(running(), 'elfFlu').state;
    expect(again.teams.map((t) => t.outShare)).toEqual(state.teams.map((t) => t.outShare));

    const id = sick[0]?.id ?? '';
    const rested = applied(state, { type: 'cocoaBreak', teamId: id }).state;
    expect(teamOf(step(rested, 120).state, id).outShare).toBe(0);
  });

  it('Elf flu: a sick team makes half as much', () => {
    const solo = (outShare: number) => {
      const s = running({
        worldDemand: [{ toyId: 'train', region: 'europe', count: 1000 }],
      });
      s.content = { ...s.content, tuning: { ...s.content.tuning, energyDrainPerDay: 0 } };
      teamOf(s, 'jingle').outShare = outShare;
      return step(s, 600).state;
    };
    const healthy = solo(0);
    const sick = solo(0.5);
    const made = (s: GameState) => s.worldWork.reduce((n, e) => n + e.count, 0);
    expect(made(sick)).toBeLessThan(made(healthy));
  });

  it('Glitter shortage: paint drops to zero, and a reorder resolves it', () => {
    const { state } = play(running(), 'glitterShortage');
    expect(state.inventory.paint).toBe(0);
    expect(state.inventory.wood).toBe(500);
    const reordered = applied(state, { type: 'reorder', part: 'paint', quantity: 100 }).state;
    expect(step(reordered, 2 * DAY).state.inventory.paint).toBe(100);
  });

  it('Blitzen is missing: that reindeer is missing, and a search party finds it', () => {
    const { state } = play(running(), 'blitzenMissing');
    expect(state.reindeer.map((r) => [r.id, r.status])).toEqual([
      ['rudolph', 'onDuty'],
      ['blitzen', 'missing'],
    ]);
    const found = applied(state, { type: 'searchParty', reindeerId: 'blitzen' }).state;
    expect(found.reindeer.every((r) => r.status === 'onDuty')).toBe(true);
  });

  it("Rudolph's nose flickers: fog threatens the route", () => {
    expect(running().fogThreat).toBe(false);
    expect(play(running(), 'noseFlicker').state.fogThreat).toBe(true);
  });

  it('Viral toy craze: 300 extra drone wishes, and no other toy', () => {
    const before = running();
    const { state } = play(before, 'toyCraze');
    expect(demandOf(state, 'drone')).toBe(demandOf(before, 'drone') + 300);
    expect(demandOf(state, 'train')).toBe(demandOf(before, 'train'));
  });

  it('Viral toy craze: adds a missing region entry too', () => {
    const before = running({ worldDemand: [] });
    const { state } = play(before, 'toyCraze');
    expect(demandOf(state, 'drone')).toBe(300);
    expect(state.worldDemand).toHaveLength(3);
  });

  it('Conveyor jam: wrapping slows to a crawl, and a repair resolves it', () => {
    const { state } = play(running(), 'conveyorJam');
    expect(stationOf(state, 'wrapping').speedFactor).toBe(0.1);
    expect(stationOf(state, 'paintShop').speedFactor).toBe(1);
    const fixed = applied(state, { type: 'repair', station: 'wrapping' }).state;
    expect(stationOf(fixed, 'wrapping').speedFactor).toBe(1);
  });

  it('Conveyor jam: a second jam does not make it faster', () => {
    const jammed = play(running(), 'conveyorJam').state;
    stationOf(jammed, 'wrapping').speedFactor = 0.05;
    expect(stationOf(play(jammed, 'conveyorJam').state, 'wrapping').speedFactor).toBe(0.05);
  });

  it('Cookie oven breaks: every team loses energy, and a break restores it', () => {
    const { state } = play(running(), 'ovenBreaks');
    expect(state.teams.map((t) => t.energy)).toEqual([0.6, 0.6, 0.6]);
    const low = running();
    teamOf(low, 'holly').energy = 0.1;
    expect(teamOf(play(low, 'ovenBreaks').state, 'holly').energy).toBe(0);
    const rested = applied(state, { type: 'cocoaBreak', teamId: 'jingle' }).state;
    expect(teamOf(step(rested, 120).state, 'jingle').energy).toBe(1);
  });

  it('rejects a disaster the content does not have', () => {
    const s = running();
    s.content = { ...s.content, disasters: [] };
    rejectedWith(s, { type: 'playDisaster', disaster: 'blizzard' }, 'unknownTarget');
  });

  it('rejects a disaster that hits something the game does not have', () => {
    const s = running();
    s.stations = s.stations.filter((st) => st.id !== 'woodshop');
    rejectedWith(s, { type: 'playDisaster', disaster: 'blizzard' }, 'unknownTarget');
  });

  it('leaves the disaster queue to the showrunner', () => {
    const { state } = play(running({ disasterQueue: ['blizzard', 'elfFlu'] }), 'blizzard');
    expect(state.disasterQueue).toEqual(['blizzard', 'elfFlu']);
  });
});

describe('replay', () => {
  it('the same seed and the same actions give the same state', () => {
    const run = () => {
      let s = running();
      for (const action of [
        { type: 'playDisaster', disaster: 'elfFlu' },
        { type: 'overtime', teamId: 'tinsel' },
        { type: 'prioritize', toyId: 'drone' },
      ] as const) {
        s = applied(s, action).state;
        s = step(s, 30).state;
      }
      return s;
    };
    expect(run()).toEqual(run());
  });
});
