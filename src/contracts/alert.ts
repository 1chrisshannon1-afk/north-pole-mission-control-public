import { z } from 'zod';
import { WishId } from './ids';

/** The two alerts a phone gives for each of its wishes. */
export const ALERT_KINDS = ['wrapped', 'delivered'] as const;
export const AlertKind = z.enum(ALERT_KINDS);
export type AlertKind = z.infer<typeof AlertKind>;

/** One alert: which wish it is for, and which of the two it is. Derived from snapshots, never sent. */
export const PhoneAlert = z.strictObject({ kind: AlertKind, wishId: WishId });
export type PhoneAlert = z.infer<typeof PhoneAlert>;
