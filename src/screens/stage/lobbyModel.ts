import type { PlayerRecord } from '../../contracts';

/** How many elf names the lobby draws at once, newest first; the count says how many joined in all. */
export const NAMES_SHOWN = 24;

/**
 * The address a phone opens to join this room: this site's own origin, so it works on any
 * deployment, and the room's code when the room is open.
 */
export function joinUrl(origin: string, roomId: string | null = null): string {
  const url = new URL('/join', origin);
  if (roomId !== null) url.searchParams.set('room', roomId);
  return url.href;
}

/** The roster with `player` added once: a phone that joins again is the same elf. */
export function withPlayer(roster: readonly PlayerRecord[], player: PlayerRecord): PlayerRecord[] {
  return roster.some((known) => known.uid === player.uid) ? [...roster] : [...roster, player];
}
