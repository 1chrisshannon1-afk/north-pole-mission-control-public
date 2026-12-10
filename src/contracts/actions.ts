import { z } from 'zod';
import {
  CityId,
  DisasterId,
  PartId,
  PlayerId,
  ReindeerId,
  Speed,
  StationId,
  TeamId,
  ToyId,
} from './ids';

/** What a person or the Head Elf can do to bring Readiness back up. */
export const RecoveryAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('assignTeam'), teamId: TeamId, station: StationId }),
  z.strictObject({ type: z.literal('cocoaBreak'), teamId: TeamId }),
  z.strictObject({ type: z.literal('reorder'), part: PartId, quantity: z.int().min(1) }),
  z.strictObject({ type: z.literal('searchParty'), reindeerId: ReindeerId }),
  z.strictObject({ type: z.literal('overtime'), teamId: TeamId }),
  z.strictObject({ type: z.literal('prioritize'), toyId: ToyId }),
  z.strictObject({ type: z.literal('repair'), station: StationId }),
  /** Brings back the elves of one team that an elf flu took out. */
  z.strictObject({ type: z.literal('nurseTeam'), teamId: TeamId }),
  /** Ends a fog threat: the flight is clear. */
  z.strictObject({ type: z.literal('clearFog') }),
]);
export type RecoveryAction = z.infer<typeof RecoveryAction>;

/** What only the showrunner can do. */
export const ShowAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('addWish'), playerId: PlayerId, toyId: ToyId, cityId: CityId }),
  z.strictObject({
    type: z.literal('playDisaster'),
    disaster: DisasterId,
    /** The phone that played the card, when one did. The event it raises carries it. */
    playerId: PlayerId.optional(),
  }),
  z.strictObject({ type: z.literal('setSpeed'), speed: Speed }),
  z.strictObject({ type: z.literal('pause'), paused: z.boolean() }),
  z.strictObject({ type: z.literal('launch') }),
]);
export type ShowAction = z.infer<typeof ShowAction>;

/** Every change to the game is one of these. */
export const Action = z.union([RecoveryAction, ShowAction]);
export type Action = z.infer<typeof Action>;

export const REJECTED_REASONS = [
  'unknownTarget',
  'notAllowedNow',
  'nothingToDo',
  'limitReached',
] as const;

/** What `apply` returns when an action does not apply; the state is unchanged. */
export const Rejected = z.strictObject({
  rejected: z.literal(true),
  reason: z.enum(REJECTED_REASONS),
});
export type Rejected = z.infer<typeof Rejected>;
