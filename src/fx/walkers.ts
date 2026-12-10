// The walkers: the room's own wishes, moving through the workshop. The page hands in the room's wishes
// as plain data (never the world's invented ones), and the walkers follow them station by station.
// Like the rest of this module it reads no game state and no clock: it is given data and elapsed time.

/** The most walkers on screen at once, leaving ones included. */
export const MAX_WALKERS = 6;

/**
 * Where the stations are on screen, measured by the page so the walkers follow the real strip: the
 * centre of each station along it (by index in `STATION_IDS`), and the floor lane they walk on, just
 * above the strip. Both are shares of the screen.
 */
export interface WalkerSpots {
  xs: readonly number[];
  laneY: number;
}

/** What the page hands the walkers each frame. */
export interface WalkerScene {
  /** The room's own wishes, oldest first. Never the world's invented wishes. */
  wishes: readonly WalkerWish[];
  spots: WalkerSpots;
}

/** How long a walker stands at each station it visits, however fast the wish is built. */
export const STATION_DWELL_MS = 1300;
/** Walking pace, in screens a second. With six stations to visit a trip lasts about 12 s. */
const SPEED = 0.2;
/** How far in from the screen's edges a walker stands, so its tag is never clipped. */
const EDGE = 0.06;
/** The least room between two standing walkers, a little over the widest tag. */
const GAP = 0.105;
/** A walker fades in at the door and out at the sleigh over this long. */
const FADE_MS = 500;
/** One new walker steps in this often, so a crowd does not arrive stacked on one spot. */
const ENTRY_EVERY_MS = 700;
const BOB = 0.008;
/** The stop after the last station: the sleigh, at the right edge. */
const SLEIGH = 6;
/** Close enough to a spot to count as standing on it. */
const ARRIVED = 0.004;

/** What the page tells the walkers about one wish. */
export interface WalkerWish {
  id: string;
  /** The player's name, as shown on the tag. */
  name: string;
  /** The wish's real toy emoji. */
  emoji: string;
  stage: 'queued' | 'building' | 'wrapped' | 'delivered';
  /** The index in `STATION_IDS` of the station it is at, while building. */
  station: number | null;
}

export interface Walker {
  id: string;
  name: string;
  emoji: string;
  /** Across and down, as shares of the screen. */
  x: number;
  y: number;
  /** Walking to a new spot now. */
  moving: boolean;
  /** Heading for the sleigh. */
  leaving: boolean;
  /** 0 to 1: how much of the walker shows, while it steps in at the door and out at the sleigh. */
  fade: number;
}

interface Tracked {
  id: string;
  name: string;
  emoji: string;
  x: number;
  /** Where it is walking to now: its stop's spot, eased clear of the walkers beside it. */
  toX: number;
  /** The stop it is at or heading for: a station index, or `SLEIGH`. */
  stop: number;
  /** How long it has stood at this stop. */
  dwell: number;
  age: number;
  /** How long it has stood at the sleigh. */
  gone: number;
  phase: number;
}

export interface Walkers {
  /**
   * Take the room's wishes and where the stations are (null: the strip is not there, so no walkers). `limit` is the most walkers allowed (0 shows none) and
   * `animate` is false where nothing may walk: each walker then stands at its spot.
   */
  update: (scene: WalkerScene | null, limit: number, animate: boolean) => void;
  tick: (dtMs: number) => void;
  view: () => readonly Walker[];
  clear: () => void;
}

const inFlight = (w: WalkerWish): boolean => w.stage === 'queued' || w.stage === 'building';

/** Which wishes get a walker now: the `room` oldest in flight, so a crowd waits its turn. Pure, so a test can ask it. */
export function pickWalkers(wishes: readonly WalkerWish[], room: number): WalkerWish[] {
  return room <= 0 ? [] : wishes.filter(inFlight).slice(0, room);
}

/** The last stop a walker may go on to: the wish's own station while it builds, the sleigh once built. */
function reach(wish: WalkerWish | undefined): number {
  if (wish === undefined || !inFlight(wish)) return SLEIGH;
  return wish.station ?? 0;
}

const fromDoor = (spots: WalkerSpots): number => Math.min(EDGE, spots.xs[0] ?? EDGE);

function stopX(stop: number, spots: WalkerSpots): number {
  if (stop >= SLEIGH) return 1 - EDGE;
  return Math.min(1 - EDGE, Math.max(EDGE, spots.xs[stop] ?? spots.xs[0] ?? EDGE));
}

/** Spread walkers that want the same spot along the floor, left to right, each clear of the next. */
function spread(wanted: readonly number[]): number[] {
  const order = wanted
    .map((_, i) => i)
    .sort((a, b) => (wanted[a] ?? 0) - (wanted[b] ?? 0) || a - b);
  const out = [...wanted];
  let floor = EDGE;
  for (const i of order) {
    floor = Math.max(out[i] ?? 0, floor);
    out[i] = floor;
    floor += GAP;
  }
  let ceiling = 1 - EDGE;
  for (const i of order.reverse()) {
    ceiling = Math.min(out[i] ?? 0, ceiling);
    out[i] = ceiling;
    ceiling -= GAP;
  }
  return out;
}

export function createWalkers(): Walkers {
  let tracked: Tracked[] = [];
  const wishes = new Map<string, WalkerWish>();
  let spots: WalkerSpots = { xs: [], laneY: 0 };
  let untilEntry = 0;
  /** The wishes that have had a walker, so a wish never walks twice. */
  const seen = new Set<string>();

  /** Give each walker standing or walking to a station its own spot; those at the sleigh go to its edge. */
  const place = (): void => {
    const here = tracked.filter((t) => t.stop < SLEIGH);
    const placed = spread(here.map((t) => stopX(t.stop, spots)));
    here.forEach((t, i) => {
      t.toX = placed[i] ?? t.toX;
    });
    for (const t of tracked) if (t.stop >= SLEIGH) t.toX = stopX(SLEIGH, spots);
  };

  /** The latest scene, so a walker can step in on a tick, once the one before it has moved on. */
  let asked: { scene: WalkerScene | null; limit: number; animate: boolean } = {
    scene: null,
    limit: 0,
    animate: true,
  };

  const sync = (): void => {
    const { scene, limit, animate } = asked;
    wishes.clear();
    if (scene === null || limit <= 0) {
      tracked = [];
      return;
    }
    spots = scene.spots;
    for (const w of scene.wishes) wishes.set(w.id, w);
    const room = Math.min(limit, MAX_WALKERS);
    if (!animate) {
      // Where nothing may walk, a walker stands at its wish's station, and a finished wish just goes.
      tracked = tracked.filter((t) => {
        const wish = wishes.get(t.id);
        return wish !== undefined && inFlight(wish);
      });
      for (const t of tracked) t.stop = reach(wishes.get(t.id));
    }
    tracked = tracked.slice(0, room);
    // Every wish gets its walk, oldest first, even one built while it waited for a place; where
    // nothing walks, only a wish still being built gets one.
    const waiting = scene.wishes.filter(
      (w) => !seen.has(w.id) && (animate ? w.stage !== 'delivered' : inFlight(w)),
    );
    for (const w of waiting) {
      if (tracked.length >= room) break;
      if (animate && untilEntry > 0) break;
      const stop = animate ? 0 : reach(w);
      tracked.push({
        id: w.id,
        name: w.name,
        emoji: w.emoji,
        x: animate ? fromDoor(spots) : stopX(stop, spots),
        toX: stopX(stop, spots),
        stop,
        dwell: 0,
        age: animate ? 0 : FADE_MS,
        gone: 0,
        phase: 0,
      });
      seen.add(w.id);
      untilEntry = ENTRY_EVERY_MS;
    }
    place();
    if (!animate) for (const t of tracked) t.x = t.toX;
  };

  return {
    update(scene, limit, animate) {
      asked = { scene, limit, animate };
      sync();
    },

    tick(dtMs) {
      const s = dtMs / 1000;
      untilEntry = Math.max(0, untilEntry - dtMs);
      const next: Tracked[] = [];
      for (const t of tracked) {
        t.age += dtMs;
        const gap = t.toX - t.x;
        if (Math.abs(gap) > 1e-4) {
          const step = SPEED * s;
          t.x = Math.abs(gap) <= step ? t.toX : t.x + Math.sign(gap) * step;
          t.phase += s;
        }
        if (Math.abs(t.toX - t.x) <= ARRIVED) {
          if (t.stop >= SLEIGH) {
            t.gone += dtMs;
            if (t.gone >= FADE_MS) continue;
          } else {
            t.dwell += dtMs;
            if (t.dwell >= STATION_DWELL_MS && reach(wishes.get(t.id)) > t.stop) {
              t.stop += 1;
              t.dwell = 0;
            }
          }
        }
        next.push(t);
      }
      tracked = next;
      sync();
    },

    view: () =>
      tracked.map((t) => {
        const moving = Math.abs(t.toX - t.x) > 1e-4;
        return {
          id: t.id,
          name: t.name,
          emoji: t.emoji,
          x: t.x,
          y: spots.laneY - (moving ? Math.abs(Math.sin(t.phase * 9)) * BOB : 0),
          moving,
          leaving: t.stop >= SLEIGH,
          fade: Math.min(1, t.age / FADE_MS) * (1 - Math.min(1, t.gone / FADE_MS)),
        };
      }),

    clear() {
      tracked = [];
      wishes.clear();
      seen.clear();
      untilEntry = 0;
    },
  };
}
