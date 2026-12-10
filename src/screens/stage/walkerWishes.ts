import { STATION_IDS, type GameState } from '../../contracts';
import { WORLD_PLAYER } from '../../showrunner';
import type { WalkerSpots, WalkerWish } from '../../fx';

/**
 * The room's own wishes, oldest first, in the shape the walkers follow. The state's `audienceWishes`
 * also holds the show's own stream of world wishes (from the `world` player, who has no name and no
 * phone); those never get a walker, so every walker carries a real player's elf name.
 */
export function walkerWishes(state: GameState, nameOf: (playerId: string) => string): WalkerWish[] {
  const emoji = new Map(state.content.toys.map((t) => [t.id, t.emoji]));
  return state.audienceWishes
    .filter((w) => w.playerId !== WORLD_PLAYER)
    .map((w) => ({
      id: w.id,
      name: nameOf(w.playerId),
      emoji: emoji.get(w.toyId) ?? '🎁',
      stage: w.stage,
      station: w.station === null ? null : STATION_IDS.indexOf(w.station),
    }));
}

/** The strip's stations, measured: the centre of each along the screen, and the strip's top edge. */
export function stationSpots(root: ParentNode, width: number, height: number): WalkerSpots | null {
  if (width <= 0 || height <= 0) return null;
  const xs: number[] = [];
  let top = Infinity;
  for (const id of STATION_IDS) {
    const chip = root.querySelector(`.np-mc__strip [data-chip="${id}"]`);
    if (chip === null) return null;
    const box = chip.getBoundingClientRect();
    xs.push((box.left + box.width / 2) / width);
    top = Math.min(top, box.top);
  }
  // The walkers stand on the floor lane's bottom edge; with no lane in the page, on the strip's top edge.
  const floor = root.querySelector('.np-mc__floor')?.getBoundingClientRect();
  return { xs, laneY: (floor === undefined ? top : floor.bottom) / height };
}
