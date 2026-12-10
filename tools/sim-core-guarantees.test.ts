// The engine's two guarantees, on the real workshop: disasters left alone cancel Christmas, and acting
// succeeds. (The start is healthy: with no disasters, doing nothing saves it; src/gameplay.test.ts.) They
// live here because they need the real content and the engine together, and neither module may
// import the other.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import {
  DISASTER_IDS,
  Plan,
  type Action,
  type DisasterId,
  type GameEvent,
  type GameState,
} from '../src/contracts';
import {
  apply,
  createGame,
  forecast,
  isRejected,
  planPlaybook,
  step,
  tuningValue,
} from '../src/sim-core';

const DAY = 24 * 60;
const FIRST_DAY = tuningValue(content, 'firstDay');
const EVE = (tuningValue(content, 'christmasEveDay') - FIRST_DAY) * DAY;
const SAVED = tuningValue(content, 'savedReadinessPercent');
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

/**
 * A show's disasters: four cards of the deck in an order drawn from the seed, one in each four-day
 * window from December 3 to December 17, at a day drawn from the seed. The last lands by December 17
 * so that a reorder (two days) or a late shift can still win its work back before Christmas Eve: a
 * toy craze that late has no capacity left to be built in.
 */
function show(seed: number): { disaster: DisasterId; day: number }[] {
  let x = seed;
  const draw = (n: number) => {
    x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    return (x >>> 8) % n;
  };
  const deck = [...DISASTER_IDS];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = draw(i + 1);
    [deck[i], deck[j]] = [deck[j] as DisasterId, deck[i] as DisasterId];
  }
  return deck.slice(0, 4).map((disaster, i) => ({ disaster, day: 3 + 4 * i + draw(3) }));
}

function running(seed: number): GameState {
  return { ...createGame(content, seed), phase: 'running' };
}

function applied(state: GameState, action: Action): { state: GameState; events: GameEvent[] } {
  const result = apply(state, action);
  if (isRejected(result))
    throw new Error(`${JSON.stringify(action)} was rejected: ${result.reason}`);
  return result;
}

/** Steps to the given morning (December 1 is day 1). */
function until(state: GameState, day: number): GameState {
  return step(state, Math.max(0, (day - FIRST_DAY) * DAY - state.minute)).state;
}

/** Steps to Christmas Eve, where the showrunner opens the launch, and launches the sleigh. */
function launch(state: GameState): { state: GameState; events: GameEvent[] } {
  const eve: GameState = { ...step(state, EVE - state.minute).state, phase: 'christmasEve' };
  return applied(eve, { type: 'launch' });
}

function outcome(events: GameEvent[]): Extract<GameEvent, { type: 'christmasOutcome' }> {
  const found = events.find((e) => e.type === 'christmasOutcome');
  if (found?.type !== 'christmasOutcome') throw new Error('The launch gave no outcome.');
  return found;
}

describe('the shows the guarantees run over', () => {
  it('put every disaster in every position', () => {
    const seen = new Set(
      SEEDS.flatMap((seed) => show(seed).map((d, i) => `${d.disaster}@${String(i)}`)),
    );
    expect(seen.size).toBe(DISASTER_IDS.length * 4);
  });
});

describe('doing nothing fails once disasters come', () => {
  it.each(SEEDS)('seed %i: with no recovery action, Christmas is not saved', (seed) => {
    let state = running(seed);
    expect(forecast(state).readiness).toBeGreaterThanOrEqual(SAVED);
    for (const { disaster, day } of show(seed)) {
      state = applied(until(state, day), { type: 'playDisaster', disaster }).state;
    }
    const end = outcome(launch(state).events);
    expect(end.outcome).not.toBe('saved');
    expect(end.readiness).toBeLessThan(SAVED);
  });
});

describe('acting succeeds', () => {
  it.each(SEEDS)("seed %i: the playbook's plan after each disaster recovers", (seed) => {
    let state = running(seed);
    for (const { disaster, day } of show(seed)) {
      state = applied(until(state, day), { type: 'playDisaster', disaster }).state;
      // A disaster that costs too little to matter (a late one, or one on a team with time to spare)
      // leaves nothing to plan: the playbook says so rather than pad a plan.
      if (forecast(state).readiness >= SAVED) continue;
      const plan = planPlaybook(state);
      expect(Plan.safeParse(plan).success).toBe(true);
      for (const { action } of plan.steps) state = applied(state, action).state;
      // Where the plan (at most five actions) falls short, the disaster's own fix finishes the job:
      // every disaster can be undone, whatever has gone before.
      if (forecast(state).readiness < SAVED) {
        const card = content.disasters.find((d) => d.id === disaster);
        for (const action of card?.fix.actions ?? []) {
          const result = apply(state, action);
          if (!isRejected(result)) state = result.state;
        }
      }
      expect(
        forecast(state).readiness,
        `after ${disaster} on day ${String(day)}`,
      ).toBeGreaterThanOrEqual(SAVED);
    }
    expect(outcome(launch(state).events).outcome).toBe('saved');
  });

  it('the scripted golden path ends at 99% or more', () => {
    // Join by QR, and wishes flow in: six phones, three wishes each.
    let state = running(1);
    const toys = content.toys.map((toy) => toy.id);
    const cities = content.cities.map((city) => city.id);
    for (let i = 0; i < 18; i++) {
      state = applied(state, {
        type: 'addWish',
        playerId: `phone-${String(i % 6)}`,
        toyId: toys[i % toys.length] ?? '',
        cityId: cities[(i * 5) % cities.length] ?? '',
      }).state;
    }

    // A player's chaos card lands and Readiness drops.
    state = until(state, 4);
    const before = forecast(state).readiness;
    state = applied(state, { type: 'playDisaster', disaster: 'glitterShortage' }).state;
    const dropped = forecast(state).readiness;
    expect(dropped).toBeLessThan(before);

    // "Head Elf, fix it": the plan is approved, and Readiness recovers.
    for (const { action } of planPlaybook(state).steps) state = applied(state, action).state;
    expect(forecast(state).readiness).toBeGreaterThanOrEqual(99);

    // A second disaster, and one fix by hand.
    state = until(state, 11);
    state = applied(state, { type: 'playDisaster', disaster: 'blitzenMissing' }).state;
    expect(forecast(state).readiness).toBeLessThan(SAVED);
    state = applied(state, { type: 'searchParty', reindeerId: 'blitzen' }).state;
    expect(forecast(state).readiness).toBeGreaterThanOrEqual(99);

    // Launch the sleigh: every phone says delivered, and Christmas ends at 100%.
    const { events } = launch(state);
    const delivered = events.filter((e) => e.type === 'giftDelivered');
    expect(delivered).toHaveLength(18);
    expect(outcome(events).outcome).toBe('saved');
    expect(outcome(events).readiness).toBeGreaterThanOrEqual(99);
  });
});
