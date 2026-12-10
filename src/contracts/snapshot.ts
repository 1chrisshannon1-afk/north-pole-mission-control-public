import { z } from 'zod';
import { Outcome } from './events';
import { CityId, DisasterId, Phase, PlayerId, ToyId, WishId } from './ids';
import { ClosedRound, OpenRound } from './round';
import { WISH_STAGES } from './state';

/** Why the chaos button is open or shut: a slot is open, a round is on, the slot is taken, calm time, or no disasters are left. */
export const CHAOS_SLOTS = ['open', 'roundOn', 'slotTaken', 'calm', 'noneLeft'] as const;
export type ChaosSlot = (typeof CHAOS_SLOTS)[number];

/** The snapshot's shape version. Bump it when the shape changes. */
export const SNAPSHOT_VERSION = 1;

/** What the phones read: small, and nothing a phone could use to cheat. */
export const PublicSnapshot = z.strictObject({
  version: z.literal(SNAPSHOT_VERSION),
  phase: Phase,
  /** Day of December, 1 to 24. */
  date: z.int().min(1).max(24),
  /** Christmas Readiness, 0 to 100. */
  readiness: z.number().min(0).max(100),
  /** Where Readiness ends if nobody acts, 0 to 100. */
  ghost: z.number().min(0).max(100),
  lastDisaster: DisasterId.nullable(),
  wishes: z.array(
    z.strictObject({
      id: WishId,
      playerId: PlayerId,
      toyId: ToyId,
      cityId: CityId,
      stage: z.enum(WISH_STAGES),
      progress: z.number().min(0).max(1),
    }),
  ),
  playerCount: z.int().min(0),
  leaderboard: z.array(
    z.strictObject({
      playerId: PlayerId,
      elfName: z.string().min(1),
      chaos: z.int().min(0),
      /** Taps put into rounds, for Top Helper. Absent until the rounds fill it (R3, R4). */
      helps: z.int().min(0).optional(),
    }),
  ),
  /** How the show ended and why, in one line. Present from the finale on. */
  ending: z.strictObject({ outcome: Outcome, why: z.string().min(1) }).optional(),
  /** The open round, so a phone can show HELP FIX IT. Absent or null when none is open. */
  round: OpenRound.nullable().optional(),
  /** The round that closed last, so a phone can say how it ended. Absent or null before the first. */
  lastRound: ClosedRound.nullable().optional(),
  /** Whether a phone may play a chaos card now, and if not why. Absent when the host does not say. */
  chaosSlot: z.enum(CHAOS_SLOTS).optional(),
});
export type PublicSnapshot = z.infer<typeof PublicSnapshot>;
