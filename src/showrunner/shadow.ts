import { RecoveryAction, type GameState } from '../contracts';
import { apply, isRejected, step } from '../sim-core';
import type { GameStore } from './store';

/**
 * The do-nothing game: a second game that receives the same wishes, disasters, speed changes and
 * launch as the real one, at the same minutes, and none of the recovery actions. Its forecast is the
 * ghost line on the gauge, and its end is the do-nothing ending.
 */
export interface Shadow {
  /** The shadow game, brought up to the real game's minute. */
  getState(): GameState;
  /**
   * Readiness the do-nothing game ended on, the share of all wishes its launch delivered (0 to 100);
   * null until it has launched. Read after `getState`, which brings the shadow up to date.
   */
  finalReadiness(): number | null;
}

const isRecovery = (action: GameState['log'][number]['action']): boolean =>
  RecoveryAction.safeParse(action).success;

/** Moves a game to `minute`; a game already there, or past it, is returned as it is. */
function advanceTo(state: GameState, minute: number): GameState {
  return minute > state.minute ? step(state, minute - state.minute).state : state;
}

/**
 * Follows `store` without subscribing to it: the real game's log says everything that was done and
 * when, so the shadow replays the log's show actions from `start` (the real game as it began, at
 * minute 0 with an empty log) and reads up to date whenever it is asked. A store that has gone back
 * (a shorter log, an earlier minute) makes the shadow start again from `start`.
 */
export function createShadow(store: GameStore, start: GameState): Shadow {
  let state = start;
  let applied = 0;
  let final: number | null = null;

  return {
    finalReadiness: () => final,
    getState() {
      const real = store.getState();
      if (real.log.length < applied || real.minute < state.minute) {
        state = start;
        applied = 0;
        final = null;
      }
      if (state.phase === 'lobby' && real.phase !== 'lobby') state = { ...state, phase: 'running' };
      for (; applied < real.log.length; applied++) {
        const entry = real.log[applied];
        if (entry === undefined) break;
        state = advanceTo(state, entry.minute);
        if (isRecovery(entry.action)) continue;
        // The real game was on Christmas Eve to launch; the shadow, which never changes phase itself, is too.
        if (entry.action.type === 'launch' && state.phase === 'running') {
          state = { ...state, phase: 'christmasEve' };
        }
        const result = apply(state, entry.action);
        if (isRejected(result)) continue;
        state = result.state;
        for (const event of result.events) {
          if (event.type === 'christmasOutcome') final = event.readiness;
        }
      }
      state = advanceTo(state, real.minute);
      return state;
    },
  };
}
