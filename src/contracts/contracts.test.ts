import type { z } from 'zod';
import { describe, expect, it } from 'vitest';
import {
  Action,
  PhoneAlert,
  Command,
  Content,
  ClosedRound,
  DisasterCard,
  Forecast,
  HELP_FIX_MAX_TAPS,
  OpenRound,
  ROUND_OUTCOMES,
  GameEvent,
  GameState,
  HeadElfAnswer,
  PLAN_BRIEF_MAX_CHARS,
  PLAN_FALLBACK_REASONS,
  ModelPlan,
  PLAN_ERROR_STATUS,
  PLAN_ROOM_HEADER,
  Plan,
  PlanErrorBody,
  PlanRequest,
  PublicSnapshot,
  RecoveryAction,
  Rejected,
  SNAPSHOT_VERSION,
  ShowAction,
  modelPlanJsonSchema,
  recoveryActionJsonSchema,
} from './index';

/** The sample survives JSON, which is how every shape crosses a boundary, and comes back equal. */
function roundTrips(schema: z.ZodType, sample: unknown): void {
  const wire: unknown = JSON.parse(JSON.stringify(sample));
  expect(schema.parse(wire)).toEqual(sample);
}

const recoverySamples: RecoveryAction[] = [
  { type: 'assignTeam', teamId: 'jingle', station: 'paintShop' },
  { type: 'cocoaBreak', teamId: 'tinsel' },
  { type: 'reorder', part: 'paint', quantity: 40 },
  { type: 'searchParty', reindeerId: 'blitzen' },
  { type: 'overtime', teamId: 'jingle' },
  { type: 'prioritize', toyId: 'drone' },
  { type: 'repair', station: 'woodshop' },
  { type: 'nurseTeam', teamId: 'jingle' },
  { type: 'clearFog' },
];

const showSamples: ShowAction[] = [
  { type: 'addWish', playerId: 'p1', toyId: 'drone', cityId: 'denver' },
  { type: 'playDisaster', disaster: 'blizzard' },
  { type: 'setSpeed', speed: 10 },
  { type: 'pause', paused: true },
  { type: 'launch' },
];

const contentSample: Content = {
  toys: [
    {
      id: 'drone',
      name: 'Drone',
      emoji: '🛸',
      parts: { plastic: 2, electronics: 3 },
      route: ['electronics', 'paintShop', 'wrapping', 'qualityCheck'],
    },
  ],
  stations: [{ id: 'woodshop', name: 'Woodshop', baseRate: 4 }],
  teams: [{ id: 'jingle', name: 'Team Jingle', skill: 1.2, station: 'woodshop' }],
  reindeer: [{ id: 'rudolph', name: 'Rudolph', strength: 2, guidesThroughFog: true }],
  cities: [{ id: 'denver', name: 'Denver', region: 'americas', latitude: 39.7, longitude: -105 }],
  disasters: [
    {
      id: 'blizzard',
      name: 'Blizzard',
      headline: 'Blizzard on the Woodshop',
      line: 'Blizzard on the Woodshop',
      effect: { kind: 'stationOffline', station: 'woodshop', days: 2 },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
  ],
  elfNames: { first: ['Jingle'], second: ['Toes'] },
  tuning: { startReadiness: 61 },
};

describe('Content', () => {
  it('round-trips', () => {
    roundTrips(Content, contentSample);
  });

  it('rejects a toy with no route', () => {
    expect(
      Content.safeParse({
        toys: [{ id: 'a', name: 'A', emoji: 'x', parts: {}, route: [] }],
      }).success,
    ).toBe(false);
  });
});

describe('Action', () => {
  it.each(recoverySamples)('round-trips recovery action $type', (action) => {
    roundTrips(RecoveryAction, action);
    roundTrips(Action, action);
  });

  it.each(showSamples)('round-trips show action $type', (action) => {
    roundTrips(ShowAction, action);
    roundTrips(Action, action);
  });

  it('keeps the unions apart', () => {
    expect(RecoveryAction.safeParse(showSamples[0]).success).toBe(false);
    expect(ShowAction.safeParse(recoverySamples[0]).success).toBe(false);
  });

  it('rejects an unknown type, a bad id and an extra field', () => {
    expect(Action.safeParse({ type: 'win' }).success).toBe(false);
    expect(Action.safeParse({ type: 'repair', station: 'attic' }).success).toBe(false);
    expect(Action.safeParse({ ...recoverySamples[1], extra: 1 }).success).toBe(false);
  });
});

describe('Rejected', () => {
  it('round-trips', () => {
    roundTrips(Rejected, { rejected: true, reason: 'unknownTarget' });
  });
});

describe('GameEvent', () => {
  it.each<GameEvent>([
    { type: 'toyBuilt', toyId: 'drone', station: 'qualityCheck' },
    { type: 'wishWrapped', wishId: 'w1', playerId: 'p1' },
    { type: 'disasterStruck', disaster: 'elfFlu' },
    { type: 'disasterStruck', disaster: 'elfFlu', by: 'p1' },
    { type: 'stockLow', part: 'paint', remaining: 3 },
    { type: 'reorderArrived', part: 'paint', quantity: 40 },
    { type: 'reindeerFound', reindeerId: 'blitzen' },
    { type: 'giftDelivered', wishId: 'w1', cityId: 'denver' },
    { type: 'cityDelivered', cityId: 'denver', wishIds: ['w1'] },
    { type: 'christmasOutcome', outcome: 'saved', delivered: 90, total: 100, readiness: 90 },
  ])('round-trips $type', (event) => {
    roundTrips(GameEvent, event);
  });
});

const openRound: OpenRound = {
  id: 'r2',
  disaster: 'blizzard',
  playerId: 'p1',
  openedAt: 1_700_000_000_000,
  taps: 12,
  tapTarget: 60,
  deadline: 1_700_000_012_000,
  phase: 'helping',
};

const closedRound: ClosedRound = {
  id: 'r1',
  disaster: 'glitterShortage',
  openedAt: 1_699_999_000_000,
  closedAt: 1_699_999_012_000,
  taps: 60,
  tapTarget: 60,
  outcome: 'fixedByRoom',
};

describe('rounds', () => {
  it('round-trips an open round, with and without the phone that played it', () => {
    roundTrips(OpenRound, openRound);
    roundTrips(OpenRound, { ...openRound, playerId: undefined, phase: 'tooSlow' });
  });

  it('takes only the two phases', () => {
    expect(OpenRound.safeParse({ ...openRound, phase: 'closed' }).success).toBe(false);
  });

  it('refuses a meter that cannot fill, a negative tap count and extra fields', () => {
    expect(OpenRound.safeParse({ ...openRound, tapTarget: 0 }).success).toBe(false);
    expect(OpenRound.safeParse({ ...openRound, taps: -1 }).success).toBe(false);
    expect(OpenRound.safeParse({ ...openRound, mood: 'sad' }).success).toBe(false);
  });

  it.each(ROUND_OUTCOMES)('round-trips a closed round that ended %s', (outcome) => {
    roundTrips(ClosedRound, { ...closedRound, outcome });
  });

  it('refuses an outcome other than the three', () => {
    expect(ClosedRound.safeParse({ ...closedRound, outcome: 'fixed' }).success).toBe(false);
  });
});

describe('DisasterCard', () => {
  const card = contentSample.disasters[0];

  it('carries one named fix with at least one action', () => {
    roundTrips(DisasterCard, card);
    expect(DisasterCard.safeParse({ ...card, fix: undefined }).success).toBe(false);
    expect(DisasterCard.safeParse({ ...card, fix: { label: 'Dig', actions: [] } }).success).toBe(
      false,
    );
    expect(
      DisasterCard.safeParse({
        ...card,
        fix: { label: '', actions: [{ type: 'clearFog' }] },
      }).success,
    ).toBe(false);
  });

  it('refuses a fix action that is not a recovery action', () => {
    const fix = { label: 'Launch', actions: [{ type: 'launch' }] };
    expect(DisasterCard.safeParse({ ...card, fix }).success).toBe(false);
  });
});

describe('GameState', () => {
  const state: GameState = {
    seed: 7,
    rng: 123456789,
    content: contentSample,
    minute: 1440,
    phase: 'running',
    speed: 10,
    paused: false,
    teams: [
      {
        id: 'jingle',
        station: 'woodshop',
        energy: 0.8,
        onBreakUntilMinute: null,
        overtimeUntilMinute: 1500,
        outShare: 0,
      },
    ],
    stations: [{ id: 'woodshop', offlineUntilMinute: 2880, speedFactor: 1, carry: 0.5 }],
    reindeer: [{ id: 'blitzen', status: 'missing' }],
    inventory: { wood: 100, paint: 0 },
    pendingReorders: [{ part: 'paint', quantity: 40, arrivesAtMinute: 4320 }],
    priorityToyId: 'drone',
    worldDemand: [{ toyId: 'drone', region: 'americas', count: 300 }],
    worldWork: [{ toyId: 'drone', region: 'americas', step: 2, count: 4 }],
    worldWrapped: [{ toyId: 'drone', region: 'americas', count: 9 }],
    audienceWishes: [
      {
        id: 'w1',
        playerId: 'p1',
        toyId: 'drone',
        cityId: 'denver',
        stage: 'building',
        station: 'paintShop',
        progress: 0.6,
      },
    ],
    disasterQueue: ['toyCraze'],
    lastDisaster: 'blizzard',
    fogThreat: false,
    round: openRound,
    roundHistory: [closedRound],
    helperTaps: { p1: 23 },
    built: 12,
    wrapped: 9,
    delivered: 0,
    log: [{ minute: 1000, action: { type: 'cocoaBreak', teamId: 'jingle' } }],
  };

  it('round-trips', () => {
    roundTrips(GameState, state);
  });

  it('rejects energy out of range', () => {
    const bad = { ...state, teams: [{ ...state.teams[0], energy: 2 }] };
    expect(GameState.safeParse(bad).success).toBe(false);
  });

  it('rejects a generator state outside 32 bits', () => {
    expect(GameState.safeParse({ ...state, rng: 2 ** 32 }).success).toBe(false);
  });

  it('rejects a world work entry at step 0, which is the demand itself', () => {
    const bad = { ...state, worldWork: [{ ...state.worldWork[0], step: 0 }] };
    expect(GameState.safeParse(bad).success).toBe(false);
  });
});

describe('Command', () => {
  const base = { id: 'c1', uid: 'u1', ts: 1_700_000_000_000 };

  it.each([
    { ...base, type: 'makeWish', payload: { toyId: 'drone', cityId: 'denver' } },
    { ...base, type: 'playChaosCard', payload: { card: 2 } },
    { ...base, key: 'k', type: 'start', payload: {} },
    { ...base, key: 'k', type: 'pause', payload: { paused: true } },
    { ...base, key: 'k', type: 'setSpeed', payload: { speed: 60 } },
    { ...base, key: 'k', type: 'playDisaster', payload: { disaster: 'conveyorJam' } },
    { ...base, type: 'helpFix', payload: { roundId: 'r1', taps: 5 } },
    { ...base, key: 'k', type: 'fixRound', payload: {} },
    { ...base, key: 'k', type: 'askHeadElf', payload: {} },
    { ...base, key: 'k', type: 'approvePlan', payload: {} },
    { ...base, key: 'k', type: 'jumpToChristmasEve', payload: {} },
    { ...base, key: 'k', type: 'launch', payload: {} },
    { ...base, key: 'k', type: 'showDoNothing', payload: {} },
    { ...base, key: 'k', type: 'rewind', payload: {} },
    { ...base, key: 'k', type: 'mute', payload: { muted: true } },
    { ...base, key: 'k', type: 'reset', payload: {} },
  ])('round-trips $type', (command) => {
    roundTrips(Command, command);
  });

  it('limits a help-fix batch to 1..HELP_FIX_MAX_TAPS taps and needs no key', () => {
    const help = (taps: number) =>
      Command.safeParse({ ...base, type: 'helpFix', payload: { roundId: 'r1', taps } }).success;
    expect(help(1)).toBe(true);
    expect(help(HELP_FIX_MAX_TAPS)).toBe(true);
    expect(help(0)).toBe(false);
    expect(help(HELP_FIX_MAX_TAPS + 1)).toBe(false);
    expect(help(1.5)).toBe(false);
    expect(
      Command.safeParse({ ...base, type: 'helpFix', payload: { roundId: '', taps: 1 } }).success,
    ).toBe(false);
  });

  it('keeps fixRound to the presenter: it needs the remote key', () => {
    expect(Command.safeParse({ ...base, type: 'fixRound', payload: {} }).success).toBe(false);
  });

  it('rejects a remote command without the key, and a card out of range', () => {
    expect(Command.safeParse({ ...base, type: 'reset', payload: {} }).success).toBe(false);
    expect(
      Command.safeParse({ ...base, type: 'playChaosCard', payload: { card: 3 } }).success,
    ).toBe(false);
  });
});

describe('PublicSnapshot', () => {
  const snapshot: PublicSnapshot = {
    version: SNAPSHOT_VERSION,
    phase: 'running',
    date: 14,
    readiness: 74,
    ghost: 40,
    lastDisaster: null,
    wishes: [
      { id: 'w1', playerId: 'p1', toyId: 'drone', cityId: 'denver', stage: 'wrapped', progress: 1 },
    ],
    playerCount: 1,
    leaderboard: [{ playerId: 'p1', elfName: 'Jingles', chaos: 2 }],
  };

  it("carries the open round and each player's helps, both optional", () => {
    const withRound: PublicSnapshot = {
      ...snapshot,
      round: openRound,
      leaderboard: [{ playerId: 'p1', elfName: 'Jingles', chaos: 2, helps: 23 }],
    };
    roundTrips(PublicSnapshot, withRound);
    roundTrips(PublicSnapshot, { ...snapshot, round: null });
  });

  it('round-trips', () => {
    roundTrips(PublicSnapshot, snapshot);
  });

  it('carries a version and refuses another one', () => {
    expect(PublicSnapshot.safeParse({ ...snapshot, version: SNAPSHOT_VERSION + 1 }).success).toBe(
      false,
    );
    const unversioned: Record<string, unknown> = { ...snapshot };
    delete unversioned['version'];
    expect(PublicSnapshot.safeParse(unversioned).success).toBe(false);
  });
});

describe('Plan', () => {
  const step = (i: number) => ({
    action: { type: 'cocoaBreak', teamId: `team${String(i)}` } as const,
    reason: `reason ${String(i)}`,
  });
  const plan: Plan = {
    source: 'ai',
    steps: [step(0), step(1), step(2)],
    narration: 'Move the teams and reorder paint.',
  };

  it('round-trips', () => {
    roundTrips(Plan, plan);
  });

  it('holds one to five steps, and only recovery actions', () => {
    expect(Plan.safeParse({ ...plan, steps: [] }).success).toBe(false);
    expect(Plan.safeParse({ ...plan, steps: [step(0)] }).success).toBe(true);
    expect(Plan.safeParse({ ...plan, steps: [0, 1, 2, 3, 4, 5].map(step) }).success).toBe(false);
    const show = { action: showSamples[0], reason: 'x' };
    expect(Plan.safeParse({ ...plan, steps: [step(0), step(1), show] }).success).toBe(false);
  });
});

describe('PlanRequest', () => {
  it('round-trips', () => {
    roundTrips(PlanRequest, { brief: 'Readiness is heading for 61%.' });
  });

  it('refuses an empty brief and one over the limit', () => {
    expect(PlanRequest.safeParse({ brief: '' }).success).toBe(false);
    const long = 'x'.repeat(PLAN_BRIEF_MAX_CHARS + 1);
    expect(PlanRequest.safeParse({ brief: long }).success).toBe(false);
  });
});

describe('HeadElfAnswer', () => {
  const plan: Plan = {
    source: 'playbook',
    steps: [0, 1, 2].map((i) => ({
      action: { type: 'cocoaBreak', teamId: `team${String(i)}` } as const,
      reason: 'rest',
    })),
    narration: 'Rest the teams.',
  };

  it('round-trips with and without a fallback reason', () => {
    roundTrips(HeadElfAnswer, { plan, fallback: null });
    for (const fallback of PLAN_FALLBACK_REASONS) roundTrips(HeadElfAnswer, { plan, fallback });
  });

  it('refuses an unknown reason', () => {
    expect(HeadElfAnswer.safeParse({ plan, fallback: 'tired' }).success).toBe(false);
  });
});

describe('Forecast', () => {
  const forecast: Forecast = {
    readiness: 61.5,
    shortfalls: [
      { kind: 'station', station: 'woodshop', wishes: 40 },
      { kind: 'part', part: 'paint', wishes: 12 },
      { kind: 'reindeer', reindeerId: 'blitzen', wishes: 3 },
    ],
  };

  it('survives the wire, and is the same for the screens and the Head Elf', () => {
    roundTrips(Forecast, forecast);
    roundTrips(Forecast, { readiness: 100, shortfalls: [] });
  });

  it('refuses a Readiness outside 0 to 100, an empty shortfall and an unknown station or part', () => {
    expect(Forecast.safeParse({ ...forecast, readiness: 101 }).success).toBe(false);
    const bad = (shortfall: unknown) =>
      Forecast.safeParse({ readiness: 50, shortfalls: [shortfall] }).success;
    expect(bad({ kind: 'station', station: 'woodshop', wishes: 0 })).toBe(false);
    expect(bad({ kind: 'station', station: 'attic', wishes: 1 })).toBe(false);
    expect(bad({ kind: 'part', part: 'glitter', wishes: 1 })).toBe(false);
  });
});

describe('ModelPlan and the plan endpoint errors', () => {
  const step = { action: recoverySamples[0] as RecoveryAction, reason: 'Paint is the bottleneck.' };
  const written = { steps: [step, step, step], narration: 'Three moves.' };

  it('is a plan without a source: the model does not say who wrote it', () => {
    roundTrips(ModelPlan, written);
    expect(ModelPlan.safeParse({ ...written, source: 'ai' }).success).toBe(false);
    expect(Plan.safeParse({ ...written, source: 'ai' }).success).toBe(true);
  });

  it('has a JSON Schema that carries the recovery actions and not the source', () => {
    const text = JSON.stringify(modelPlanJsonSchema());
    expect(text).toContain('"assignTeam"');
    expect(text).not.toContain('"source"');
    expect(text).not.toContain('"launch"');
  });

  it('gives each error one status, and the body names the error', () => {
    for (const error of Object.keys(PLAN_ERROR_STATUS)) {
      expect(PlanErrorBody.safeParse({ error }).success).toBe(true);
    }
    expect(PlanErrorBody.safeParse({ error: 'tired' }).success).toBe(false);
    expect(PLAN_ERROR_STATUS.capReached).toBe(429);
    expect(PLAN_ROOM_HEADER).toBe('X-Room-Code');
  });
});

describe('JSON Schema of the recovery actions', () => {
  it('is generated and matches the snapshot', () => {
    expect(recoveryActionJsonSchema()).toMatchSnapshot();
  });

  it('names every recovery action', () => {
    const text = JSON.stringify(recoveryActionJsonSchema());
    for (const { type } of recoverySamples) expect(text).toContain(`"${type}"`);
    for (const { type } of showSamples) expect(text).not.toContain(`"${type}"`);
  });
});

/** Every source file of the module, as text. */
const sources = import.meta.glob<string>(['./*.ts', '!./*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('imports', () => {
  it('contracts imports nothing else from the repository', () => {
    const files = Object.entries(sources);
    expect(files.length).toBeGreaterThan(0);
    for (const [file, source] of files) {
      for (const match of source.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)) {
        const target = match[1] ?? '';
        const ok = target === 'zod' || /^\.\/[\w-]+$/.test(target);
        expect(ok, `${file} imports ${target}`).toBe(true);
      }
    }
  });
});

describe('PhoneAlert', () => {
  it('round-trips both kinds', () => {
    roundTrips(PhoneAlert, { kind: 'wrapped', wishId: 'w1' });
    roundTrips(PhoneAlert, { kind: 'delivered', wishId: 'w1' });
  });

  it('refuses a third kind, a missing wish and extra fields', () => {
    expect(PhoneAlert.safeParse({ kind: 'queued', wishId: 'w1' }).success).toBe(false);
    expect(PhoneAlert.safeParse({ kind: 'wrapped' }).success).toBe(false);
    expect(PhoneAlert.safeParse({ kind: 'wrapped', wishId: 'w1', text: 'hi' }).success).toBe(false);
  });
});
