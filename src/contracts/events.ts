import { z } from 'zod';
import { CityId, DisasterId, PartId, PlayerId, ReindeerId, StationId, ToyId, WishId } from './ids';

/** The engine's only output besides state. */
/**
 * How the show ended: saved (at or above `savedReadinessPercent`), saved just (at or above
 * `justSavedReadinessPercent`: delivered, but some gifts late) and cancelled (below that).
 */
export const OUTCOMES = ['saved', 'justSaved', 'cancelled'] as const;
export const Outcome = z.enum(OUTCOMES);
export type Outcome = z.infer<typeof Outcome>;

export const GameEvent = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('toyBuilt'), toyId: ToyId, station: StationId }),
  z.strictObject({ type: z.literal('wishWrapped'), wishId: WishId, playerId: PlayerId.optional() }),
  /** A disaster landed. `by` is the phone that played it; the CHAOS button and the Grinch leave it out. */
  z.strictObject({
    type: z.literal('disasterStruck'),
    disaster: DisasterId,
    by: PlayerId.optional(),
  }),
  z.strictObject({ type: z.literal('stockLow'), part: PartId, remaining: z.int().min(0) }),
  z.strictObject({ type: z.literal('reorderArrived'), part: PartId, quantity: z.int().min(1) }),
  z.strictObject({ type: z.literal('reindeerFound'), reindeerId: ReindeerId }),
  z.strictObject({
    type: z.literal('giftDelivered'),
    wishId: WishId,
    cityId: CityId,
    playerId: PlayerId.optional(),
  }),
  /** The sleigh has been to a city: the audience wishes it left there, possibly none. */
  z.strictObject({ type: z.literal('cityDelivered'), cityId: CityId, wishIds: z.array(WishId) }),
  /** The end of the show's story, fired once, by the launch. */
  z.strictObject({
    type: z.literal('christmasOutcome'),
    outcome: Outcome,
    /** Wishes the sleigh carried, and every wish there was. */
    delivered: z.int().min(0),
    total: z.int().min(0),
    /** The share of all wishes that were delivered, 0 to 100. */
    readiness: z.number().min(0).max(100),
  }),
]);
export type GameEvent = z.infer<typeof GameEvent>;
