import { describe, expect, it } from 'vitest';
import { Plan, type Action, type Content, type GameState } from '../contracts';
import { apply, createGame, forecast, isRejected, planPlaybook, step } from './index';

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
      parts: { plastic: 2, electronics: 1, wrapping: 1 },
      route: ['electronics', 'wrapping', 'qualityCheck'],
    },
  ],
  stations: [
    { id: 'woodshop', name: 'Woodshop', baseRate: 6 },
    { id: 'electronics', name: 'Electronics', baseRate: 6 },
    { id: 'paintShop', name: 'Paint Shop', baseRate: 6 },
    { id: 'wrapping', name: 'Wrapping', baseRate: 8 },
    { id: 'qualityCheck', name: 'Quality Check', baseRate: 8 },
  ],
  teams: [
    { id: 'jingle', name: 'Team Jingle', skill: 1, station: 'woodshop' },
    { id: 'tinsel', name: 'Team Tinsel', skill: 1, station: 'electronics' },
    { id: 'holly', name: 'Team Holly', skill: 1, station: 'paintShop' },
    { id: 'ginger', name: 'Team Ginger', skill: 1, station: 'wrapping' },
    { id: 'snow', name: 'Team Snow', skill: 1, station: 'qualityCheck' },
  ],
  reindeer: [
    { id: 'rudolph', name: 'Rudolph', strength: 1, guidesThroughFog: true },
    { id: 'dasher', name: 'Dasher', strength: 1, guidesThroughFog: false },
    { id: 'blitzen', name: 'Blitzen', strength: 2, guidesThroughFog: false },
  ],
  cities: [
    { id: 'denver', name: 'Denver', region: 'americas', latitude: 39.7, longitude: -105 },
    { id: 'oslo', name: 'Oslo', region: 'europe', latitude: 59.9, longitude: 10.7 },
  ],
  disasters: [
    {
      id: 'blitzenMissing',
      name: 'Blitzen is missing',
      headline: 'Blitzen is missing',
      line: 'Blitzen is missing',
      effect: { kind: 'reindeerMissing', reindeerId: 'blitzen' },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
    {
      id: 'conveyorJam',
      name: 'Conveyor jam',
      headline: 'Jam',
      line: 'Jam',
      effect: { kind: 'stationSlowdown', station: 'wrapping', factor: 0.05 },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
  ],
  elfNames: { first: ['Jingle'], second: ['Toes'] },
  tuning: {
    firstDay: 1,
    christmasEveDay: 24,
    startStockPerPart: 5000,
    stockLowThreshold: 50,
    startWishesPerToyAndRegion: 300,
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
    fogCapacityLoss: 0.25,
    planMinActions: 1,
    planMaxActions: 5,
  },
};

/** A running game on the morning of the given day, with each action applied in turn. */
function game(day: number, actions: Action[] = [], tuning: Content['tuning'] = {}): GameState {
  const content = { ...fixture, tuning: { ...fixture.tuning, ...tuning } };
  let state: GameState = { ...createGame(content, 7), phase: 'running' };
  state = step(state, (day - 1) * DAY).state;
  for (const action of actions) state = applied(state, action);
  return state;
}

function applied(state: GameState, action: Action): GameState {
  const result = apply(state, action);
  if (isRejected(result)) throw new Error(`${action.type} was rejected: ${result.reason}`);
  return result.state;
}

/** The state after every step of the plan, applied in order. */
function afterPlan(state: GameState, plan: Plan): GameState {
  return plan.steps.reduce((s, { action }) => applied(s, action), state);
}

const jammed = () => game(3, [{ type: 'playDisaster', disaster: 'conveyorJam' }]);
const blitzenGone = () => game(3, [{ type: 'playDisaster', disaster: 'blitzenMissing' }]);
const lowOnPlastic = () => game(3, [], { startStockPerPart: 150 });
const fogged = () => ({ ...game(3), fogThreat: true });
/** A team of the wrapping line, short of half its elves, in a workshop with little time to spare. */
const flu = () => {
  const state = game(3, [], { startWishesPerToyAndRegion: 600 });
  return {
    ...state,
    teams: state.teams.map((team) =>
      team.id === 'ginger' ? { ...team, energy: 1, outShare: 0.9 } : team,
    ),
  };
};

describe('planPlaybook', () => {
  it('returns one to five reasoned steps, labelled as the playbook, that apply in order', () => {
    for (const state of [jammed(), blitzenGone(), lowOnPlastic(), fogged()]) {
      const plan = planPlaybook(state);
      expect(Plan.safeParse(plan).success).toBe(true);
      expect(plan.source).toBe('playbook');
      expect(plan.steps.length).toBeGreaterThanOrEqual(1);
      expect(plan.steps.length).toBeLessThanOrEqual(5);
      expect(() => afterPlan(state, plan)).not.toThrow();
    }
  });

  it('pads nothing: every action in a plan raises the forecast, and the plan raises it', () => {
    for (const state of [jammed(), blitzenGone(), lowOnPlastic(), fogged(), flu()]) {
      const plan = planPlaybook(state);
      const full = forecast(afterPlan(state, plan)).readiness;
      expect(full).toBeGreaterThan(forecast(state).readiness);
      plan.steps.forEach((_, i) => {
        const without: Plan = { ...plan, steps: plan.steps.filter((__, j) => j !== i) };
        const readiness = forecast(afterPlan(state, without)).readiness;
        expect(readiness, `step ${String(i)} adds nothing`).toBeLessThan(full);
      });
    }
  });

  it('gives the same plan for the same state, and leaves the state alone', () => {
    const state = jammed();
    const before = structuredClone(state);
    expect(planPlaybook(state)).toEqual(planPlaybook(state));
    expect(state).toEqual(before);
  });

  it('repairs a jammed station first, and the plan wins the wishes back', () => {
    const state = jammed();
    const plan = planPlaybook(state);
    expect(plan.steps[0]?.action).toEqual({ type: 'repair', station: 'wrapping' });
    expect(plan.steps[0]?.reason).toContain('Wrapping');
    expect(forecast(state).readiness).toBeLessThan(90);
    expect(forecast(afterPlan(state, plan)).readiness).toBe(100);
  });

  it('sends a search party for a missing reindeer', () => {
    const state = blitzenGone();
    const plan = planPlaybook(state);
    expect(plan.steps[0]?.action).toEqual({ type: 'searchParty', reindeerId: 'blitzen' });
    expect(forecast(afterPlan(state, plan)).readiness).toBe(100);
  });

  it('reorders every part that will run out, not only the one the forecast names', () => {
    const state = lowOnPlastic();
    const { shortfalls } = forecast(state);
    // A wish waits for the first part it lacks, so the forecast blames wood and plastic alone.
    const named = shortfalls.flatMap((s) => (s.kind === 'part' ? [s.part] : []));
    expect(named.sort()).toEqual(['plastic', 'wood']);
    const plan = planPlaybook(state);
    const reordered = plan.steps.flatMap(({ action }) =>
      action.type === 'reorder' ? [action.part] : [],
    );
    expect(reordered).toEqual(expect.arrayContaining(['wood', 'plastic', 'electronics']));
    for (const { action } of plan.steps) {
      if (action.type === 'reorder') expect(action.quantity).toBeLessThanOrEqual(500);
    }
    expect(forecast(afterPlan(state, plan)).readiness).toBeGreaterThan(forecast(state).readiness);
  });

  it('plans one fix, not three, for one broken thing', () => {
    expect(planPlaybook(blitzenGone()).steps).toHaveLength(1);
    expect(planPlaybook(fogged()).steps.map(({ action }) => action)).toEqual([
      { type: 'clearFog' },
    ]);
  });

  it('brings the sick elves back with soup, not a break', () => {
    const state = flu();
    const plan = planPlaybook(state);
    expect(plan.steps[0]?.action).toEqual({ type: 'nurseTeam', teamId: 'ginger' });
    expect(plan.steps[0]?.reason).toContain('Team Ginger');
    expect(forecast(afterPlan(state, plan)).readiness).toBeCloseTo(100);
  });

  it('says so in words, and plans nothing, when nothing would raise the forecast', () => {
    const state = game(5);
    expect(forecast(state).readiness).toBe(100);
    expect(() => planPlaybook(state)).toThrow(
      /Nothing the playbook could do would raise the forecast/,
    );
  });

  it('says where Readiness is heading and what it goes after', () => {
    const plan = planPlaybook(jammed());
    expect(plan.narration).toMatch(/^Readiness is heading for \d+%\./);
    expect(plan.narration).toContain('Wrapping');
  });

  it('plans only while the show is running', () => {
    expect(() => planPlaybook({ ...game(3), phase: 'lobby' })).toThrow(RangeError);
    expect(() => planPlaybook({ ...game(3), phase: 'christmasEve' })).toThrow(RangeError);
  });
});
