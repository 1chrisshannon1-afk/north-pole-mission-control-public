import type { DisasterId, GameState } from '../contracts';
import { mix } from './mix';

/**
 * The card the CHAOS button draws. It is a function of the game alone (its seed, minute and
 * history), so a replay of the same game draws the same card. It skips the disaster that struck last,
 * any waiting in the queue and any that already had a round this show (a later fix of the same card
 * would undo an earlier miss), as long as that leaves something to draw. Null when the deck is empty.
 * A player's face-down card passes its index, so each of the three cards draws its own disaster.
 */
export function drawDisaster(state: GameState, card?: number): DisasterId | null {
  const deck = state.content.disasters.map((card) => card.id);
  const fresh = deck.filter((id) => id !== state.lastDisaster && !state.disasterQueue.includes(id));
  const played = new Set([
    ...state.roundHistory.map((r) => r.disaster),
    ...(state.round === null ? [] : [state.round.disaster]),
  ]);
  const unplayed = fresh.filter((id) => !played.has(id));
  const pool = unplayed.length > 0 ? unplayed : fresh.length > 0 ? fresh : deck;
  if (pool.length === 0) return null;
  const salt = card === undefined ? [] : [card + 1];
  return (
    pool[mix(state.seed, state.minute, state.log.length, state.rng, ...salt) % pool.length] ?? null
  );
}
