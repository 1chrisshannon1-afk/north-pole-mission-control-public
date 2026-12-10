import {
  PART_IDS,
  type Forecast,
  type GameState,
  type PartId,
  type Shortfall,
  type StationId,
} from '../contracts';
import { tuningValue } from './create';
import { sleighCapacity } from './sleigh';
import { step } from './step';

const MINUTES_PER_DAY = 24 * 60;

/** The minute the clock waits at: the start of Christmas Eve. */
function christmasEveMinute(state: GameState): number {
  const days =
    tuningValue(state.content, 'christmasEveDay') - tuningValue(state.content, 'firstDay');
  return days * MINUTES_PER_DAY;
}

/**
 * Runs a copy of the game forward to Christmas Eve with no further actions, and reads Readiness off
 * where it ends: the share of all wishes that are built, wrapped and carried by the reindeer on duty.
 * The sleigh carries the share of the wishes that the strength on duty is of the whole team's, and
 * nothing at all in fog without a reindeer that can guide through it. The input is not changed.
 */
export function forecast(state: GameState): Forecast {
  const remaining = Math.max(0, christmasEveMinute(state) - state.minute);
  const end = step(state, remaining).state;
  const { content } = end;

  const toyById = new Map(content.toys.map((toy) => [toy.id, toy]));
  const toy = (id: string) => {
    const found = toyById.get(id);
    if (found === undefined) throw new Error(`The content has no toy "${id}".`);
    return found;
  };

  // Where every wish is: done with its route, or waiting at one station.
  let wrapped = 0;
  let total = 0;
  const waiting = new Map<StationId, number>();
  const blocked = new Map<PartId, number>();
  const wait = (station: StationId, count: number, firstStop: boolean, toyId: string) => {
    const lacking = firstStop
      ? PART_IDS.find((part) => (end.inventory[part] ?? 0) < (toy(toyId).parts[part] ?? 0))
      : undefined;
    if (lacking !== undefined) blocked.set(lacking, (blocked.get(lacking) ?? 0) + count);
    else waiting.set(station, (waiting.get(station) ?? 0) + count);
  };

  for (const entry of end.worldDemand) {
    total += entry.count;
    const first = toy(entry.toyId).route[0];
    if (first !== undefined && entry.count > 0) wait(first, entry.count, true, entry.toyId);
  }
  for (const entry of end.worldWork) {
    total += entry.count;
    const at = toy(entry.toyId).route[entry.step];
    if (at !== undefined) wait(at, entry.count, false, entry.toyId);
  }
  for (const entry of end.worldWrapped) {
    total += entry.count;
    wrapped += entry.count;
  }
  // World wishes the sleigh has delivered are counted in `delivered` and no longer held anywhere.
  const audienceDelivered = end.audienceWishes.filter((w) => w.stage === 'delivered').length;
  const worldDelivered = Math.max(0, end.delivered - audienceDelivered);
  total += worldDelivered;
  wrapped += worldDelivered;
  for (const wish of end.audienceWishes) {
    total += 1;
    if (wish.stage === 'wrapped' || wish.stage === 'delivered') wrapped += 1;
    else if (wish.station !== null)
      wait(wish.station, 1, toy(wish.toyId).route[0] === wish.station, wish.toyId);
  }

  // The sleigh.
  const { capacity, open } = sleighCapacity(end, total);
  const carried = Math.min(wrapped, capacity);

  const shortfalls: Shortfall[] = [];
  for (const [station, wishes] of waiting) shortfalls.push({ kind: 'station', station, wishes });
  for (const [part, wishes] of blocked) shortfalls.push({ kind: 'part', part, wishes });
  // What a missing reindeer keeps off the sleigh, and then what the fog does on top of that.
  const strandedByDeer = wrapped - Math.min(wrapped, open);
  const strandedByFog = Math.min(wrapped, open) - carried;
  const sleigh = [
    ...(strandedByDeer > 0 ? sleighShortfalls(end, false, strandedByDeer) : []),
    ...(strandedByFog > 0 ? sleighShortfalls(end, true, strandedByFog) : []),
  ];
  // One reindeer can be both missing and the one that guides through fog: it is one shortfall.
  for (const item of sleigh) {
    const same = shortfalls.find((s) => s.kind === 'reindeer' && s.reindeerId === item.reindeerId);
    if (same?.kind === 'reindeer') same.wishes += item.wishes;
    else shortfalls.push(item);
  }

  shortfalls.sort((a, b) => b.wishes - a.wishes || compareLabels(label(a), label(b)));
  return { readiness: total === 0 ? 100 : (carried / total) * 100, shortfalls };
}

/** Orders two labels by their code units, so the result never depends on the host's locale. */
export function compareLabels(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function label(s: Shortfall): string {
  return s.kind === 'station'
    ? `station:${s.station}`
    : s.kind === 'part'
      ? `part:${s.part}`
      : `reindeer:${s.reindeerId}`;
}

/** The stranded wishes, split over the reindeer that are missing (in fog, over those that could guide). */
function sleighShortfalls(
  end: GameState,
  fogged: boolean,
  stranded: number,
): Extract<Shortfall, { kind: 'reindeer' }>[] {
  const { reindeer } = end.content;
  const missing = reindeer.filter((r) =>
    end.reindeer.some((s) => s.id === r.id && s.status === 'missing'),
  );
  const causes = fogged ? reindeer.filter((r) => r.guidesThroughFog) : missing;
  const weight = causes.reduce((sum, r) => sum + r.strength, 0);
  if (causes.length === 0) return [];
  const exact = causes.map((r) =>
    weight === 0 ? stranded / causes.length : (stranded * r.strength) / weight,
  );
  // Whole wishes that add up to exactly the stranded count: the largest remainders take the rest.
  const whole = exact.map((x) => Math.floor(x));
  const remainder = exact.map((x) => x % 1);
  let left = stranded - whole.reduce((a, b) => a + b, 0);
  const byRemainder = causes
    .map((_, i) => i)
    .sort((a, b) => (remainder[b] ?? 0) - (remainder[a] ?? 0) || a - b);
  for (const i of byRemainder) {
    if (left <= 0) break;
    whole[i] = (whole[i] ?? 0) + 1;
    left -= 1;
  }
  return causes.flatMap((r, i) =>
    (whole[i] ?? 0) > 0
      ? [{ kind: 'reindeer' as const, reindeerId: r.id, wishes: whole[i] ?? 0 }]
      : [],
  );
}
