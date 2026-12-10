import { PART_IDS, type Content, type GameState } from '../contracts';
import { nextRandom, seedToRng } from './random';

/** A named tuning number. A missing one is an error, never a guess. */
export function tuningValue(content: Content, name: string): number {
  const value = content.tuning[name];
  if (value === undefined) throw new Error(`The content has no tuning number "${name}".`);
  return value;
}

/** A new game on December 1 at midnight, in the lobby, with the seed's world demand. */
export function createGame(content: Content, seed: number): GameState {
  if (!Number.isInteger(seed))
    throw new RangeError(`The seed must be an integer, not ${String(seed)}.`);
  const stock = tuningValue(content, 'startStockPerPart');
  const wishes = tuningValue(content, 'startWishesPerToyAndRegion');
  const regions = [...new Set(content.cities.map((city) => city.region))];

  let rng = seedToRng(seed);
  // Every toy has the same total on every seed, so the workshop's load does not depend on the seed;
  // the seed only decides how the toy's wishes spread over the regions (each region draws a weight
  // of 0.5 to 1.5).
  const worldDemand = content.toys.flatMap((toy) => {
    const weights = regions.map(() => {
      const draw = nextRandom(rng);
      rng = draw.rng;
      return 0.5 + draw.value;
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    const exact = weights.map((w) => (wishes * regions.length * w) / sum);
    const counts = exact.map((x) => Math.floor(x));
    // Whole wishes that add up to exactly the toy's total: the largest remainders take the rest.
    let left = Math.round(wishes * regions.length) - counts.reduce((a, b) => a + b, 0);
    const byRemainder = exact
      .map((x, i) => ({ i, rest: x - Math.floor(x) }))
      .sort((a, b) => b.rest - a.rest || a.i - b.i);
    for (const { i } of byRemainder) {
      if (left <= 0) break;
      counts[i] = (counts[i] ?? 0) + 1;
      left -= 1;
    }
    return regions.map((region, i) => ({ toyId: toy.id, region, count: counts[i] ?? 0 }));
  });

  return {
    seed,
    rng,
    content,
    minute: 0,
    phase: 'lobby',
    speed: 1,
    paused: false,
    teams: content.teams.map((team) => ({
      id: team.id,
      station: team.station,
      energy: 1,
      onBreakUntilMinute: null,
      overtimeUntilMinute: null,
      outShare: 0,
    })),
    stations: content.stations.map((station) => ({
      id: station.id,
      offlineUntilMinute: null,
      speedFactor: 1,
      carry: 0,
    })),
    reindeer: content.reindeer.map((r) => ({ id: r.id, status: 'onDuty' })),
    inventory: Object.fromEntries(PART_IDS.map((part) => [part, stock])),
    pendingReorders: [],
    priorityToyId: null,
    worldDemand,
    worldWork: [],
    worldWrapped: [],
    audienceWishes: [],
    disasterQueue: [],
    lastDisaster: null,
    fogThreat: false,
    round: null,
    roundHistory: [],
    helperTaps: {},
    built: 0,
    wrapped: 0,
    delivered: 0,
    log: [],
  };
}
