import { z } from 'zod';
import { PartId, ReindeerId, StationId } from './ids';

/**
 * One binding constraint on Christmas Readiness: a station, a part or a reindeer, and how many
 * wishes it keeps from the sleigh by Christmas Eve. The screens and the Head Elf's brief both read
 * this one shape.
 */
export const Shortfall = z.discriminatedUnion('kind', [
  /** Wishes still waiting at this station when Christmas Eve comes. */
  z.strictObject({ kind: z.literal('station'), station: StationId, wishes: z.int().min(1) }),
  /** Wishes that cannot be built because the stock of this part runs out. */
  z.strictObject({ kind: z.literal('part'), part: PartId, wishes: z.int().min(1) }),
  /** Wrapped wishes the sleigh cannot carry because this reindeer is missing (or must guide through fog). */
  z.strictObject({ kind: z.literal('reindeer'), reindeerId: ReindeerId, wishes: z.int().min(1) }),
]);
export type Shortfall = z.infer<typeof Shortfall>;

/** What the game ends at if nobody acts: Readiness, and the reasons it is not 100. */
export const Forecast = z.strictObject({
  /** Christmas Readiness, 0 to 100: the share of all wishes that will be on the sleigh. */
  readiness: z.number().min(0).max(100),
  /** Largest first; together they account for every wish that misses the sleigh. Empty at 100. */
  shortfalls: z.array(Shortfall),
});
export type Forecast = z.infer<typeof Forecast>;
