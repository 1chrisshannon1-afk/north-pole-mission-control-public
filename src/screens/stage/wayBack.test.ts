// The stage is red only while the Head Elf has a way back, and its headline names the disaster
// still in force (issue #142).
import { describe, expect, it } from 'vitest';
import { content } from '../../content';
import type { DisasterId, GameState } from '../../contracts';
import { apply, createGame, forecast, isRejected, planPlaybook, step } from '../../sim-core';
import { hasWayBack, missedDisasterInForce, standingOf, storyOf } from './selectors';

const DAY = 24 * 60;

function strike(state: GameState, disaster: DisasterId): GameState {
  const result = apply(state, { type: 'playDisaster', disaster });
  if (isRejected(result)) throw new Error(result.reason);
  return result.state;
}

/** Blitzen goes missing on day 6 and nobody finds him; the room misses that round. */
function blitzenMissed(): GameState {
  const start: GameState = step({ ...createGame(content, 1), phase: 'running' }, 5 * DAY).state;
  const struck = strike(start, 'blitzenMissing');
  return {
    ...struck,
    roundHistory: [
      {
        id: 'round-1',
        disaster: 'blitzenMissing',
        openedAt: 0,
        closedAt: 1,
        taps: 0,
        tapTarget: 20,
        outcome: 'missed',
      },
    ],
  };
}

/** Christmas Eve is hours away: the woodshop went down, a toy craze just landed, and nothing can win it back. */
function hopeless(): GameState {
  const start: GameState = step({ ...createGame(content, 1), phase: 'running' }, 21 * DAY).state;
  const later = step(strike(start, 'blizzard'), 2 * DAY).state;
  // The saving line is raised to 100 so the test does not hang on a forecast a hair above 90.
  const strict = { ...content, tuning: { ...content.tuning, savedReadinessPercent: 100 } };
  return {
    ...strike(later, 'toyCraze'),
    content: strict,
    roundHistory: blitzenMissed().roundHistory,
  };
}

describe('the way back from red', () => {
  it('is red after a missed round while the forecast is under the line, and the playbook has a plan', () => {
    const state = blitzenMissed();
    const readiness = forecast(state).readiness / 100;
    expect(standingOf(state, readiness)).toBe('disaster');
    expect(hasWayBack(state)).toBe(true);
    expect(() => planPlaybook(state)).not.toThrow();
  });

  it('names the reindeer still missing in the headline, ahead of a station bottleneck', () => {
    const state = blitzenMissed();
    const f = forecast(state);
    const story = storyOf(state, f.readiness / 100, f.shortfalls);
    expect(story.tone).toBe('bad');
    expect(story.lead).toBe('Blitzen is still missing.');
  });

  /** The cookie oven breaks on day 6 and the room misses that round. */
  function ovenMissed(): GameState {
    const start: GameState = step({ ...createGame(content, 1), phase: 'running' }, 5 * DAY).state;
    return {
      ...strike(start, 'ovenBreaks'),
      roundHistory: [
        {
          id: 'round-1',
          disaster: 'ovenBreaks',
          openedAt: 0,
          closedAt: 1,
          taps: 0,
          tapTarget: 20,
          outcome: 'missed',
        },
      ],
    };
  }

  it('says the missed disaster is still in force, and that only the room can fix what comes next, while its effect lasts', () => {
    const state = ovenMissed();
    const f = forecast(state);
    const story = storyOf(state, f.readiness / 100, f.shortfalls);
    expect(story.tag).toBe('🚨 DISASTER');
    expect(story.lead).toBe('The cookie oven is still broken.');
    expect(story.detail).toContain('Only the room can fix what comes next');
  });

  it('goes back to the generic station headline once the effect is over', () => {
    // Every team has had its rest, so nothing of the oven is left in force.
    const base = ovenMissed();
    const rested = {
      ...base,
      teams: base.teams.map((t) => ({ ...t, energy: 1, onBreakUntilMinute: null })),
    };
    expect(missedDisasterInForce(rested)).toBeNull();
    const f = forecast(rested);
    const story = storyOf(rested, f.readiness / 100, f.shortfalls);
    expect(story.lead).not.toContain('oven');
    // A round the room fixed is never named, however tired the teams are.
    const fixed = {
      ...base,
      roundHistory: base.roundHistory.map((r) => ({ ...r, outcome: 'fixedByRoom' as const })),
    };
    expect(missedDisasterInForce(fixed)).toBeNull();
  });

  it('is not red when the playbook can do nothing: the headline and the plan agree', () => {
    const state = hopeless();
    const f = forecast(state);
    expect(f.readiness / 100).toBeLessThan(1);
    expect(hasWayBack(state)).toBe(false);
    expect(() => planPlaybook(state)).toThrow(/Nothing the playbook could do/);
    expect(storyOf(state, f.readiness / 100, f.shortfalls, false).tone).not.toBe('bad');
    expect(standingOf(state, f.readiness / 100, false)).toBe('atRisk');
  });
});
