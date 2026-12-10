import { z } from 'zod';
import { RecoveryAction } from './actions';
import { CityId, DisasterId, PartId, ReindeerId, StationId, TeamId, ToyId } from './ids';

export const Toy = z.strictObject({
  id: ToyId,
  name: z.string().min(1),
  emoji: z.string().min(1),
  /** How many of each part one toy uses. */
  parts: z.partialRecord(PartId, z.int().min(0)),
  /** The stations a toy passes through, in order. */
  route: z.array(StationId).min(1),
});
export type Toy = z.infer<typeof Toy>;

export const Station = z.strictObject({
  id: StationId,
  name: z.string().min(1),
  /** Toys per simulated hour for one team of skill 1 at full energy. */
  baseRate: z.number().min(0),
});
export type Station = z.infer<typeof Station>;

export const Team = z.strictObject({
  id: TeamId,
  name: z.string().min(1),
  skill: z.number().min(0),
  station: StationId,
});
export type Team = z.infer<typeof Team>;

export const Reindeer = z.strictObject({
  id: ReindeerId,
  name: z.string().min(1),
  strength: z.number().min(0),
  /** Fog needs the one that can guide through it. */
  guidesThroughFog: z.boolean(),
});
export type Reindeer = z.infer<typeof Reindeer>;

export const City = z.strictObject({
  id: CityId,
  name: z.string().min(1),
  region: z.string().min(1),
  /** True for a place the audience can wish toys to; the world's cities carry no flag. */
  audience: z.boolean().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
export type City = z.infer<typeof City>;

/** What a disaster does, as data. The engine reads these; it holds no per-disaster rules of its own. */
export const DisasterEffect = z.discriminatedUnion('kind', [
  /** A station makes nothing for a number of simulated days. */
  z.strictObject({ kind: z.literal('stationOffline'), station: StationId, days: z.number().gt(0) }),
  /** Part of one team (chosen by the engine from its seeded generator) is out. */
  z.strictObject({ kind: z.literal('teamOut'), fraction: z.number().gt(0).max(1) }),
  /** The stock of one part drops to zero. */
  z.strictObject({ kind: z.literal('stockZero'), part: PartId }),
  /** The stock of one part drops by this share (a disaster that hurts, but can be lived through). */
  z.strictObject({ kind: z.literal('stockLoss'), part: PartId, fraction: z.number().gt(0).max(1) }),
  /** One reindeer is missing, so sleigh capacity falls. */
  z.strictObject({ kind: z.literal('reindeerMissing'), reindeerId: ReindeerId }),
  /** Fog threatens the route: only a reindeer that guides through fog can lead it. */
  z.strictObject({ kind: z.literal('fogThreat') }),
  /** A burst of extra wishes for one toy. */
  z.strictObject({ kind: z.literal('extraWishes'), toyId: ToyId, count: z.int().min(1) }),
  /** A station's rate is multiplied by a factor below one. */
  z.strictObject({
    kind: z.literal('stationSlowdown'),
    station: StationId,
    factor: z.number().min(0).lt(1),
  }),
  /** Every team loses this share of its full energy. */
  z.strictObject({ kind: z.literal('energyLoss'), amount: z.number().gt(0).max(1) }),
]);
export type DisasterEffect = z.infer<typeof DisasterEffect>;

/** The one named fix that undoes a disaster: what the stage shows, and what the sim applies when it lands. */
export const DisasterFix = z.strictObject({
  /** A short imperative the stage and the phones show, such as "Dig out the Woodshop". */
  label: z.string().min(1),
  /** Applied together when the fix lands. */
  actions: z.array(RecoveryAction).min(1),
});
export type DisasterFix = z.infer<typeof DisasterFix>;

export const DisasterCard = z.strictObject({
  id: DisasterId,
  name: z.string().min(1),
  /** The alert feed's line when it lands. */
  headline: z.string().min(1),
  /** What happened, in one short line, for the stage's full-screen takeover. */
  line: z.string().min(1),
  /** The Head Elf's scripted line for the round: what broke, why it matters, why this fix; the card's `line` stands in when absent. */
  explanation: z.string().min(1).optional(),
  /** The stage headline while the disaster was missed and its effect is still in force: "The cookie oven is still broken". */
  stillLine: z.string().min(1).optional(),
  effect: DisasterEffect,
  fix: DisasterFix,
});
export type DisasterCard = z.infer<typeof DisasterCard>;

/** A generated elf name is one word from each list, in that order. A name a player types is a `PlayerName`. */
export const ElfNameParts = z.strictObject({
  first: z.array(z.string().min(1)).min(1),
  second: z.array(z.string().min(1)).min(1),
});
export type ElfNameParts = z.infer<typeof ElfNameParts>;

/** Everything the game is made of, as data. */
export const Content = z.strictObject({
  toys: z.array(Toy).min(1),
  stations: z.array(Station).min(1),
  teams: z.array(Team).min(1),
  reindeer: z.array(Reindeer).min(1),
  cities: z.array(City).min(1),
  disasters: z.array(DisasterCard).min(1),
  elfNames: ElfNameParts,
  /** Named tuning numbers. */
  tuning: z.record(z.string(), z.number()),
});
export type Content = z.infer<typeof Content>;
