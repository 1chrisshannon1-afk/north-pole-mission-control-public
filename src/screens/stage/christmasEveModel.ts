import { geoInterpolate } from 'd3-geo';
import type { City, Flight, PlayerRecord, Toy } from '../../contracts';

/** A longitude and latitude, in degrees. */
export type LonLat = [number, number];

const lonLat = (city: City): LonLat => [city.longitude, city.latitude];

/** The North Pole's latitude: the sleigh sets out from it and comes home to it. */
export const POLE_LATITUDE = 90;

/** How many legs the sleigh rests at the Pole after landing, before the takeover ends. */
export const HOME_HOLD_LEGS = 1;

/**
 * The points the sleigh flies through: the North Pole, each city in route order, the North Pole. The
 * Pole takes the longitude of its neighbouring city, so the camera does not swing as it sets out or lands.
 */
export function sleighPath(route: readonly City[]): LonLat[] {
  const first = route[0];
  const last = route[route.length - 1];
  if (first === undefined || last === undefined) return [[0, POLE_LATITUDE]];
  return [[first.longitude, POLE_LATITUDE], ...route.map(lonLat), [last.longitude, POLE_LATITUDE]];
}

/** How far, in degrees of longitude, the trip home bows away from the straight run up the last city's meridian. */
const HOME_BOW = 40;

/**
 * A point `t` (0 to 1) of the way along a leg: the great circle between its ends, and on the way
 * home bowed sideways so the return reads as an arc and never as a straight line down a meridian.
 */
function along(from: LonLat, to: LonLat, t: number, home: boolean): LonLat {
  const [lon, lat] = geoInterpolate(from, to)(t);
  return home ? [lon + HOME_BOW * Math.sin(Math.PI * t), lat] : [lon, lat];
}

/**
 * The trail of the trip home as far as `t` (0 to 1) of it is flown, as points close enough that
 * drawing straight between them follows the arc.
 */
export function homeTrail(route: readonly City[], t: number): LonLat[] {
  const path = sleighPath(route);
  const from = path[path.length - 2];
  const to = path[path.length - 1];
  if (from === undefined || to === undefined || path.length < 3) return [];
  const steps = Math.max(1, Math.ceil(24 * Math.min(1, Math.max(0, t))));
  return Array.from({ length: steps + 1 }, (_, i) =>
    along(from, to, (Math.min(1, Math.max(0, t)) * i) / steps, true),
  );
}

/**
 * Where the sleigh is after `leg` legs: 0 at the North Pole, the route's length at the last city, and
 * one more leg back at the North Pole. Each leg follows the great circle between two points, the way
 * the sleigh really flies; the way home bows to one side so it is an arc.
 */
export function sleighPosition(route: readonly City[], leg: number): LonLat {
  const path = sleighPath(route);
  const last = Math.min(path.length - 2, Math.max(0, Math.floor(leg)));
  const from = path[last];
  const to = path[last + 1];
  if (from === undefined || to === undefined) return path[0] ?? [0, POLE_LATITUDE];
  return along(from, to, Math.min(1, Math.max(0, leg - last)), last === path.length - 2);
}

/** How far along the trip the sleigh is at `now`, in legs: the route's cities, then the leg home. */
export function tripLeg(flight: Flight, now: number): number {
  const legs = flight.route.length + 1;
  return Math.min(legs, Math.max(0, (now - flight.startedAt) / flight.msPerCity));
}

/** When the takeover ends: the sleigh has flown home and rested there a moment. */
export function takeoverEnd(flight: Flight): number {
  return flight.startedAt + (flight.route.length + 1 + HOME_HOLD_LEGS) * flight.msPerCity;
}

/** The delivered counter: the sleigh's whole load, counted up as it flies, ending on the true number. */
export function deliveredCount(delivered: number, leg: number, cities: number): number {
  if (cities === 0) return delivered;
  return Math.round(delivered * Math.min(1, Math.max(0, leg / cities)));
}

/** How many elf names one city's label spells out before saying "+n". */
export const LABEL_NAMES = 2;

/**
 * The elf names to write by each city: the elves whose wishes go there, in name order. A city with
 * no audience wish has no label. Names come from the players' records, which the host checked
 * against the elf-name list, so nothing a person typed reaches the screen.
 */
export function cityLabels(
  wishes: readonly { playerId: string; cityId: string }[],
  players: readonly PlayerRecord[],
): Map<string, string> {
  const nameOf = new Map(players.map((player) => [player.uid, player.elfName]));
  const names = new Map<string, Set<string>>();
  for (const wish of wishes) {
    const name = nameOf.get(wish.playerId);
    if (name === undefined) continue;
    names.set(wish.cityId, (names.get(wish.cityId) ?? new Set()).add(name));
  }
  return new Map(
    [...names].map(([cityId, set]) => {
      const sorted = [...set].sort();
      const extra = sorted.length - LABEL_NAMES;
      const shown = sorted.slice(0, LABEL_NAMES).join(', ');
      return [cityId, extra > 0 ? `${shown} +${String(extra)}` : shown];
    }),
  );
}

/** The map the stage draws: a globe, or the flat map when the page address says `?map=flat`. */
export type MapStyle = 'globe' | 'flat';

export function mapStyleFromSearch(search: string): MapStyle {
  return new URLSearchParams(search).get('map') === 'flat' ? 'flat' : 'globe';
}

/**
 * What to say at each city the audience wished for: "Captain Tinsel's drone", the first delivered
 * wish there (in the order the wishes were made) from a player in the room. A city with no such wish
 * has no entry, and the world's wishes, whose player is not one of the elves, are left out.
 */
export function cityWishLines(
  wishes: readonly { playerId: string; cityId: string; toyId: string; stage: string }[],
  players: readonly PlayerRecord[],
  toys: readonly Pick<Toy, 'id' | 'name'>[],
): Map<string, string> {
  const nameOf = new Map(players.map((player) => [player.uid, player.elfName]));
  const toyOf = new Map(toys.map((toy) => [toy.id, toy.name.toLowerCase()]));
  const lines = new Map<string, string>();
  for (const wish of wishes) {
    const elf = nameOf.get(wish.playerId);
    const toy = toyOf.get(wish.toyId);
    if (wish.stage !== 'delivered' || elf === undefined || toy === undefined) continue;
    if (!lines.has(wish.cityId)) lines.set(wish.cityId, `${elf}\u2019s ${toy}`);
  }
  return lines;
}

/**
 * The line under the counter, for the whole leg `step` the sleigh has reached (0 at the North Pole,
 * the city count at the last city, one more at home). At the start the sleigh is leaving the North
 * Pole; at each city it says where it has delivered (naming one room wish there, if any) and how many
 * cities are done; after the last it is heading home, and at the end it is home. The Pole is not a city.
 */
export function caption(args: {
  cities: readonly City[];
  step: number;
  wishLines: ReadonlyMap<string, string>;
}): string {
  const { cities, step, wishLines } = args;
  if (step > cities.length) return 'Home to the North Pole';
  const city = step === 0 ? undefined : cities[step - 1];
  if (city === undefined) return 'Leaving the North Pole';
  const wish = wishLines.get(city.id);
  const where = wish === undefined ? city.name : `${city.name} \u00b7 ${wish}`;
  const home = step === cities.length ? ' \u00b7 heading home to the North Pole' : '';
  return `Delivered to ${where} \u00b7 ${String(step)} of ${String(cities.length)} cities${home}`;
}
