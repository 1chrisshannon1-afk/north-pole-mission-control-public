import type { City, GameEvent, GameState } from '../contracts';
import { tuningValue } from './create';
import { outcomeFor } from './ending';

/** Every wish there is: the world's, in whatever state, and the audience's. */
export function wishTotal(state: GameState): number {
  const counts = (entries: { count: number }[]) => entries.reduce((sum, e) => sum + e.count, 0);
  const audienceDelivered = state.audienceWishes.filter((w) => w.stage === 'delivered').length;
  return (
    counts(state.worldDemand) +
    counts(state.worldWork) +
    counts(state.worldWrapped) +
    Math.max(0, state.delivered - audienceDelivered) +
    state.audienceWishes.length
  );
}

/**
 * How many wishes the sleigh can carry: the share of all wishes that the strength of the reindeer on
 * duty is of the whole team's, and nothing in fog unless one on duty can guide through it. A
 * reindeer that guides still flies a fog slowly, so the sleigh takes `fogCapacityLoss` less of that
 * share until the fog is cleared. `open` is what it would carry with no fog at all.
 */
export function sleighCapacity(
  state: GameState,
  total: number,
): { capacity: number; open: number; fogged: boolean } {
  const { reindeer } = state.content;
  const onDuty = state.reindeer.filter((r) => r.status === 'onDuty');
  const strengthOf = (id: string) => reindeer.find((r) => r.id === id)?.strength ?? 0;
  const allStrength = reindeer.reduce((sum, r) => sum + r.strength, 0);
  const dutyStrength = onDuty.reduce((sum, r) => sum + strengthOf(r.id), 0);
  const guided = onDuty.some((r) => reindeer.find((c) => c.id === r.id)?.guidesThroughFog);
  const fogged = state.fogThreat && !guided;
  const open = allStrength === 0 ? 0 : Math.round((dutyStrength / allStrength) * total);
  const slowed = state.fogThreat && guided ? 1 - tuningValue(state.content, 'fogCapacityLoss') : 1;
  const capacity = fogged ? 0 : Math.round(open * slowed);
  return { capacity, open, fogged };
}

/**
 * The cities in the order midnight reaches them: it moves westward from the date line, so the
 * easternmost longitude comes first. (The stage draws the sleigh leaving the North Pole for the first
 * of them and coming home to the Pole after the last; the Pole is not a city.) Cities on one meridian go in the order of their ids.
 */
export function sleighRoute(cities: City[]): City[] {
  return [...cities].sort(
    (a, b) => b.longitude - a.longitude || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * The launch: the sleigh loads what it can carry, the audience's wishes first and then the world's,
 * flies the route, and the show ends with one outcome. A wish the sleigh cannot take stays where it is.
 */
export function launchSleigh(s: GameState, events: GameEvent[]): void {
  const total = wishTotal(s);
  let seats = sleighCapacity(s, total).capacity;

  const aboard = new Map<string, string[]>();
  for (const wish of s.audienceWishes) {
    if (wish.stage !== 'wrapped' || seats === 0) continue;
    wish.stage = 'delivered';
    wish.progress = 1;
    aboard.set(wish.cityId, [...(aboard.get(wish.cityId) ?? []), wish.id]);
    seats -= 1;
    s.delivered += 1;
  }
  for (const entry of s.worldWrapped) {
    const take = Math.min(entry.count, seats);
    entry.count -= take;
    seats -= take;
    s.delivered += take;
  }
  s.worldWrapped = s.worldWrapped.filter((entry) => entry.count > 0);

  for (const city of sleighRoute(s.content.cities)) {
    const wishIds = aboard.get(city.id) ?? [];
    for (const wishId of wishIds) {
      const wish = s.audienceWishes.find((w) => w.id === wishId);
      events.push({ type: 'giftDelivered', wishId, cityId: city.id, playerId: wish?.playerId });
    }
    events.push({ type: 'cityDelivered', cityId: city.id, wishIds });
  }

  const readiness = total === 0 ? 100 : (s.delivered / total) * 100;
  events.push({
    type: 'christmasOutcome',
    outcome: outcomeFor(s.content, readiness),
    delivered: s.delivered,
    total,
    readiness,
  });
  s.phase = 'finale';
}
