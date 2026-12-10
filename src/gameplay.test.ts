// The rework's promises about the real workshop: it starts healthy, each disaster costs something
// visible, and each disaster's one fix wins most of it back. These run the real content through the
// real engine, so they live above both modules.
import { describe, expect, it } from 'vitest';
import type { Action, DisasterCard, GameEvent, GameState } from './contracts';
import { content } from './content';
import { apply, createGame, forecast, isRejected, planPlaybook, step } from './sim-core';

const DAY = 24 * 60;
const saved = content.tuning['savedReadinessPercent'] ?? NaN;

/** The show a few days in: running, with no wishes made and nothing done. */
function game(seed: number, day: number): GameState {
  const start: GameState = { ...createGame(content, seed), phase: 'running' };
  return step(start, (day - 1) * DAY).state;
}

function applied(state: GameState, action: Action): GameState {
  const result = apply(state, action);
  if (isRejected(result)) throw new Error(`${action.type} was refused: ${result.reason}`);
  return result.state;
}

const card = (id: string): DisasterCard => {
  const found = content.disasters.find((d) => d.id === id);
  if (found === undefined) throw new Error(`no disaster ${id}`);
  return found;
};

const strike = (state: GameState, id: string): GameState =>
  applied(state, { type: 'playDisaster', disaster: card(id).id });

/** The card's one fix, as the room would send it: an action a team has no use for is left out. */
function fix(state: GameState, id: string): GameState {
  let next = state;
  for (const action of card(id).fix.actions) {
    const result = apply(next, action);
    if (!isRejected(result)) next = result.state;
    else if (result.reason !== 'nothingToDo') throw new Error(`${action.type}: ${result.reason}`);
  }
  return next;
}

const readiness = (state: GameState): number => forecast(state).readiness;
const seeds = (count: number): number[] => Array.from({ length: count }, (_, i) => i + 1);

/** Plays the show to the end with nobody doing anything, and says how it ended. */
function outcomeOf(state: GameState): Extract<GameEvent, { type: 'christmasOutcome' }> {
  const eve = (content.tuning['christmasEveDay'] ?? NaN) - (content.tuning['firstDay'] ?? NaN);
  const there = step(state, Math.max(0, eve * DAY - state.minute)).state;
  const result = apply({ ...there, phase: 'christmasEve' }, { type: 'launch' });
  if (isRejected(result)) throw new Error(`launch was refused: ${result.reason}`);
  const found = result.events.find((e) => e.type === 'christmasOutcome');
  if (found?.type !== 'christmasOutcome') throw new Error('The launch ended with no outcome.');
  return found;
}

const DISASTERS = content.disasters.map((d) => d.id);
/** About the third day of the show: the calm opening is over and the first disaster lands. */
const DISASTER_DAY = 5;
const VISIBLE_DROP = 5;

describe('a healthy start', () => {
  it('ends saved, at 95% or more, on every one of 30 seeds, with no disasters and no actions', () => {
    for (const seed of seeds(30)) {
      const start = game(seed, 1);
      expect(readiness(start), `seed ${String(seed)} forecast`).toBeGreaterThanOrEqual(95);
      const end = outcomeOf(start);
      expect(end.outcome, `seed ${String(seed)}`).toBe('saved');
      expect(end.readiness, `seed ${String(seed)}`).toBeGreaterThanOrEqual(95);
    }
  });
});

describe('a disaster left unfixed', () => {
  it.each(DISASTERS)('%s drops the forecast by a visible amount', (id) => {
    for (const seed of seeds(8)) {
      const before = game(seed, DISASTER_DAY);
      const drop = readiness(before) - readiness(strike(before, id));
      expect(drop, `seed ${String(seed)}`).toBeGreaterThanOrEqual(VISIBLE_DROP);
    }
  });

  it.each(DISASTERS)('%s costs a survivable amount, never over 30 points', (id) => {
    for (const seed of seeds(8)) {
      for (const day of [DISASTER_DAY, 8]) {
        const before = game(seed, day);
        const drop = readiness(before) - readiness(strike(before, id));
        expect(drop, `seed ${String(seed)} day ${String(day)}`).toBeLessThanOrEqual(30);
      }
    }
  });

  it('leaves a rough night, not zero, after five missed rounds', () => {
    for (const seed of seeds(8)) {
      let state = game(seed, 3);
      DISASTERS.slice(0, 5).forEach((id, i) => {
        state = strike(step(state, 3 * DAY * (i === 0 ? 0 : 1)).state, id);
      });
      expect(readiness(state), `seed ${String(seed)}`).toBeGreaterThan(10);
    }
  });

  it('ends below the saved line when any two are left, whichever two', () => {
    for (const seed of seeds(3)) {
      const before = game(seed, DISASTER_DAY);
      DISASTERS.forEach((first, i) => {
        for (const second of DISASTERS.slice(i + 1)) {
          const after = readiness(strike(strike(before, first), second));
          expect(after, `seed ${String(seed)}: ${first} and ${second}`).toBeLessThan(saved);
        }
      });
    }
  });
});

describe("a disaster's own fix", () => {
  it.each(DISASTERS)('%s: applied right after, it wins back at least 80% of the drop', (id) => {
    for (const seed of seeds(8)) {
      const before = game(seed, DISASTER_DAY);
      const struck = strike(before, id);
      const drop = readiness(before) - readiness(struck);
      const won = readiness(fix(struck, id)) - readiness(struck);
      expect(
        won,
        `seed ${String(seed)}: won ${String(won)} of ${String(drop)}`,
      ).toBeGreaterThanOrEqual(0.8 * drop);
    }
  });

  it('is one fix: after it, the disaster no longer shows in the game', () => {
    const struck = strike(game(1, DISASTER_DAY), 'noseFlicker');
    expect(struck.fogThreat).toBe(true);
    expect(fix(struck, 'noseFlicker').fogThreat).toBe(false);
    const flu = strike(game(1, DISASTER_DAY), 'elfFlu');
    expect(flu.teams.some((t) => t.outShare > 0)).toBe(true);
    expect(fix(flu, 'elfFlu').teams.every((t) => t.outShare === 0)).toBe(true);
  });
});

describe('there is always a way back from red (issue #142)', () => {
  const ids = content.disasters.map((d) => d.id);

  /** A disaster, a few days of the show, then a second disaster whose own fix is played at once. */
  function afterTwo(seed: number, day: number, first: string, second: string): GameState {
    const struck = strike(game(seed, day), first);
    const later = strike(step(struck, 2 * DAY).state, second);
    return fix(later, second);
  }

  it('keeps the search party for a missing Blitzen in the plan after a later disaster was played and fixed', () => {
    for (const seed of seeds(3)) {
      const state = afterTwo(seed, 6, 'blitzenMissing', 'conveyorJam');
      expect(state.reindeer.find((r) => r.id === 'blitzen')?.status).toBe('missing');
      const plan = planPlaybook(state);
      expect(plan.steps.map((s) => s.action)).toContainEqual({
        type: 'searchParty',
        reindeerId: 'blitzen',
      });
      // Approving the plan, action by action, brings Blitzen back and raises Readiness.
      let next = state;
      for (const { action } of plan.steps) next = applied(next, action);
      expect(next.reindeer.find((r) => r.id === 'blitzen')?.status).toBe('onDuty');
      expect(readiness(next)).toBeGreaterThan(readiness(state));
    }
  });

  it('has a plan that raises Readiness, once approved, wherever the playbook has one under the line', () => {
    for (const first of ids) {
      for (const second of ids) {
        for (const day of [4, 10, 16, 21]) {
          const state = afterTwo(1, day, first, second);
          if (readiness(state) >= saved) continue;
          const label = `${first} then ${second} on day ${String(day)}`;
          // Where nothing at all would raise the forecast the playbook throws, and the stage is
          // not red then (src/screens/stage/wayBack.test.ts pins it); anywhere else it wins back.
          let plan;
          try {
            plan = planPlaybook(state);
          } catch {
            continue;
          }
          let next = state;
          for (const { action } of plan.steps) next = applied(next, action);
          expect(readiness(next), label).toBeGreaterThan(readiness(state));
        }
      }
    }
  }, 60_000);
});
