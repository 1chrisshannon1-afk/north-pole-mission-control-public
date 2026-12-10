import { z } from 'zod';
import { DisasterId, PlayerId } from './ids';

/** A round is `helping` while the room taps, then `tooSlow` while the presenter may have the Head Elf fix it. */
export const ROUND_PHASES = ['helping', 'tooSlow'] as const;
export const RoundPhase = z.enum(ROUND_PHASES);
export type RoundPhase = z.infer<typeof RoundPhase>;

/** How a round ended: the room filled the meter, the Head Elf fixed it, or the disaster stays unfixed. */
export const ROUND_OUTCOMES = ['fixedByRoom', 'fixedByHeadElf', 'missed'] as const;
export const RoundOutcome = z.enum(ROUND_OUTCOMES);
export type RoundOutcome = z.infer<typeof RoundOutcome>;

/** The most taps one `helpFix` command may carry, so a phone can batch its taps. */
export const HELP_FIX_MAX_TAPS = 20;

/** The stage's chaos takeover holds the screen this long after a round opens; the tap window starts after it. */
export const CHAOS_TAKEOVER_MS = 3000;

/**
 * Whole seconds the room has left to tap, the same on the stage and the phone: nothing counts down
 * while the takeover still holds the screen, so the room sees the full window, not a share of it.
 */
export function tapSecondsLeft(round: { openedAt: number; deadline: number }, now: number): number {
  const from = Math.max(now, round.openedAt + CHAOS_TAKEOVER_MS);
  return Math.max(0, Math.ceil((round.deadline - from) / 1000));
}

/** The one disaster round that is open. The game clock is stopped while it is. */
export const OpenRound = z.strictObject({
  id: z.string().min(1),
  disaster: DisasterId,
  /** The phone that played the card; absent when the Grinch did. */
  playerId: PlayerId.optional(),
  /** Milliseconds since the epoch. */
  openedAt: z.int().min(0),
  /** Taps the room has made so far. */
  taps: z.int().min(0),
  /** Taps that fill the meter. */
  tapTarget: z.int().min(1),
  /** Milliseconds since the epoch at which the current phase ends. */
  deadline: z.int().min(0),
  phase: RoundPhase,
});
export type OpenRound = z.infer<typeof OpenRound>;

/** A round that has ended, kept for the stage's colour rule, the explanation and the finale. */
export const ClosedRound = z.strictObject({
  id: z.string().min(1),
  disaster: DisasterId,
  playerId: PlayerId.optional(),
  openedAt: z.int().min(0),
  /** Milliseconds since the epoch. */
  closedAt: z.int().min(0),
  taps: z.int().min(0),
  tapTarget: z.int().min(1),
  outcome: RoundOutcome,
});
export type ClosedRound = z.infer<typeof ClosedRound>;

/** Taps each player has put in over the show, for Top Helper. */
export const HelperTaps = z.record(PlayerId, z.int().min(0));
export type HelperTaps = z.infer<typeof HelperTaps>;
