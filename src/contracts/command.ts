import { z } from 'zod';
import { CityId, DisasterId, PlayerId, Speed, ToyId } from './ids';
import { PlayerName } from './player-name';
import { HELP_FIX_MAX_TAPS } from './round';

const base = {
  /** Unique per command; the host applies each id once. */
  id: z.string().min(1),
  uid: z.string().min(1),
  /** Milliseconds since the epoch, stamped by the sender. */
  ts: z.int().min(0),
};

const remote = { ...base, key: z.string().min(1) };

/** What a phone or the presenter's remote asks the host to do. The host decides what it does. */
export const Command = z.discriminatedUnion('type', [
  // A player's phone.
  z.strictObject({
    ...base,
    type: z.literal('makeWish'),
    payload: z.strictObject({ toyId: ToyId, cityId: CityId }),
  }),
  z.strictObject({
    ...base,
    type: z.literal('playChaosCard'),
    payload: z.strictObject({ card: z.union([z.literal(0), z.literal(1), z.literal(2)]) }),
  }),
  z.strictObject({
    ...base,
    type: z.literal('helpFix'),
    payload: z.strictObject({
      roundId: z.string().min(1),
      taps: z.int().min(1).max(HELP_FIX_MAX_TAPS),
    }),
  }),
  // The presenter's remote, which carries the remote's key.
  z.strictObject({ ...remote, type: z.literal('start'), payload: z.strictObject({}) }),
  z.strictObject({
    ...remote,
    type: z.literal('pause'),
    payload: z.strictObject({ paused: z.boolean() }),
  }),
  z.strictObject({
    ...remote,
    type: z.literal('setSpeed'),
    payload: z.strictObject({ speed: Speed }),
  }),
  z.strictObject({
    ...remote,
    type: z.literal('playDisaster'),
    payload: z.strictObject({ disaster: DisasterId }),
  }),
  /** The F key: the Head Elf fixes the open round. */
  z.strictObject({ ...remote, type: z.literal('fixRound'), payload: z.strictObject({}) }),
  z.strictObject({ ...remote, type: z.literal('askHeadElf'), payload: z.strictObject({}) }),
  z.strictObject({ ...remote, type: z.literal('approvePlan'), payload: z.strictObject({}) }),
  z.strictObject({ ...remote, type: z.literal('jumpToChristmasEve'), payload: z.strictObject({}) }),
  z.strictObject({ ...remote, type: z.literal('launch'), payload: z.strictObject({}) }),
  z.strictObject({ ...remote, type: z.literal('showDoNothing'), payload: z.strictObject({}) }),
  z.strictObject({ ...remote, type: z.literal('rewind'), payload: z.strictObject({}) }),
  z.strictObject({
    ...remote,
    type: z.literal('mute'),
    payload: z.strictObject({ muted: z.boolean() }),
  }),
  z.strictObject({ ...remote, type: z.literal('reset'), payload: z.strictObject({}) }),
]);
export type Command = z.infer<typeof Command>;

type Without<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A command of the presenter's remote, which carries the remote's key. */
export type RemoteCommand = Extract<Command, { key: string }>;

/** A remote command before it is stamped with an id, a sender, a time and the key. */
export type RemoteBody = Without<RemoteCommand, 'id' | 'uid' | 'ts' | 'key'>;

/** A player joins the room once, with a name: the random elf name, or one they typed. */
export const PlayerRecord = z.strictObject({ uid: PlayerId, elfName: PlayerName });
export type PlayerRecord = z.infer<typeof PlayerRecord>;
