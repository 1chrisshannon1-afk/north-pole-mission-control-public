import {
  SNAPSHOT_VERSION,
  type GameState,
  type PlayerRecord,
  type PublicSnapshot,
} from '../contracts';
import { endingReason, forecast, outcomeFor, tuningValue } from '../sim-core';

const MINUTES_PER_DAY = 24 * 60;

type PlayerId = string;

/** The id world wishes carry. They are the show's own, so the phones never see them. */
export const WORLD_PLAYER: PlayerId = 'world';

/** The day of December the game is on, held at Christmas Eve. */
export function dayOf(state: GameState): number {
  const day = tuningValue(state.content, 'firstDay') + Math.floor(state.minute / MINUTES_PER_DAY);
  return Math.min(day, tuningValue(state.content, 'christmasEveDay'));
}

/** How the game ended and why, in one line. */
function endingOf(state: GameState, final: number): NonNullable<PublicSnapshot['ending']> {
  const outcome = outcomeFor(state.content, final);
  return { outcome, why: endingReason(state, outcome) };
}

/**
 * What the phones read. `shadow` is the do-nothing game, whose forecast is the ghost. After the
 * launch Readiness is the share the sleigh delivered, `final`; before it, the forecast. The audience's
 * wishes are listed, the world's are not, so the size depends on the audience and not on the show's
 * length. The leaderboard is the top players by chaos, best first, and holds those who caused some chaos or helped fix a round.
 */
export function buildSnapshot(input: {
  state: GameState;
  shadow: GameState;
  players: readonly PlayerRecord[];
  chaos: ReadonlyMap<PlayerId, number>;
  final: number | null;
}): PublicSnapshot {
  const { state, shadow, players, chaos, final } = input;
  const size = tuningValue(state.content, 'leaderboardSize');
  const leaderboard = players
    .map((player) => ({
      playerId: player.uid,
      elfName: player.elfName,
      chaos: chaos.get(player.uid) ?? 0,
      helps: state.helperTaps[player.uid] ?? 0,
    }))
    .filter((entry) => entry.chaos > 0 || entry.helps > 0)
    .sort((a, b) => b.chaos - a.chaos || a.elfName.localeCompare(b.elfName))
    .slice(0, size);
  const readiness = state.phase === 'finale' && final !== null ? final : forecast(state).readiness;
  return {
    version: SNAPSHOT_VERSION,
    phase: state.phase,
    date: dayOf(state),
    readiness,
    ghost: forecast(shadow).readiness,
    lastDisaster: state.lastDisaster,
    wishes: state.audienceWishes
      .filter((wish) => wish.playerId !== WORLD_PLAYER)
      .map((wish) => ({
        id: wish.id,
        playerId: wish.playerId,
        toyId: wish.toyId,
        cityId: wish.cityId,
        stage: wish.stage,
        progress: wish.progress,
      })),
    playerCount: players.length,
    leaderboard,
    ...(state.phase === 'finale' && final !== null ? { ending: endingOf(state, final) } : {}),
    round: state.round,
    lastRound: state.roundHistory.at(-1) ?? null,
  };
}
