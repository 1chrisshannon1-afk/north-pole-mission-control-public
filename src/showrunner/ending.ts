import type { GameState, Outcome, PublicSnapshot } from '../contracts';
import { endingReason, outcomeFor } from '../sim-core';

/** What the finale draws: how the show ended, in the numbers the stage shows. Plain data. */
export interface Ending {
  outcome: Outcome;
  /** One line that says why, from what happened. */
  reason: string;
  /** True when this is the do-nothing game's ending, shown from the remote, and not the show's own. */
  doNothing: boolean;
  /** Christmas Readiness at the end, 0 to 100. */
  readiness: number;
  /** Gifts the sleigh delivered, the world's included. */
  delivered: number;
  /** Wishes the audience made. */
  wishes: number;
  /** Disasters that struck. */
  disasters: number;
  /** Elves that joined. */
  elves: number;
  /** The Top Chaos Agents, best first. */
  leaderboard: PublicSnapshot['leaderboard'];
}

/**
 * The ending of a finished game: `snapshot` is what the phones read for it and `game` is the game it
 * is the end of (the show's, or the do-nothing one). The tier is the engine's own (`outcomeFor`).
 */
export function buildEnding(input: {
  snapshot: PublicSnapshot;
  game: GameState;
  doNothing: boolean;
}): Ending {
  const { snapshot, game, doNothing } = input;
  const outcome = outcomeFor(game.content, snapshot.readiness);
  return {
    outcome,
    reason: endingReason(game, outcome),
    doNothing,
    readiness: snapshot.readiness,
    delivered: game.delivered,
    wishes: snapshot.wishes.length,
    disasters: game.log.filter((entry) => entry.action.type === 'playDisaster').length,
    elves: snapshot.playerCount,
    leaderboard: snapshot.leaderboard,
  };
}
