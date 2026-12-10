import { z } from 'zod';
import { Action } from './actions';
import { Content } from './content';
import { ClosedRound, HelperTaps, OpenRound } from './round';
import {
  CityId,
  DisasterId,
  PartId,
  Phase,
  PlayerId,
  ReindeerId,
  Speed,
  StationId,
  TeamId,
  ToyId,
  WishId,
} from './ids';

export const TeamState = z.strictObject({
  id: TeamId,
  station: StationId,
  /** 0 to 1. */
  energy: z.number().min(0).max(1),
  onBreakUntilMinute: z.int().min(0).nullable(),
  overtimeUntilMinute: z.int().min(0).nullable(),
  /** Share of the team out sick, 0 to 1. */
  outShare: z.number().min(0).max(1),
});
export type TeamState = z.infer<typeof TeamState>;

export const StationState = z.strictObject({
  id: StationId,
  offlineUntilMinute: z.int().min(0).nullable(),
  /** 0 to 1: a jam lowers it. */
  speedFactor: z.number().min(0).max(1),
  /** Work done towards the next toy, in toys. It never banks more than one while the station waits. */
  carry: z.number().min(0),
});
export type StationState = z.infer<typeof StationState>;

export const ReindeerState = z.strictObject({
  id: ReindeerId,
  status: z.enum(['onDuty', 'missing']),
});
export type ReindeerState = z.infer<typeof ReindeerState>;

/** World demand: a count of unbuilt wishes per toy and region (none has passed its first station). */
export const WorldDemand = z.strictObject({
  toyId: ToyId,
  region: z.string().min(1),
  count: z.int().min(0),
});
export type WorldDemand = z.infer<typeof WorldDemand>;

/** World wishes past their first station: a count per toy, region and the route step they wait at. */
export const WorldWork = z.strictObject({
  toyId: ToyId,
  region: z.string().min(1),
  /** An index into the toy's route, from 1: step 0 is the unbuilt demand itself. */
  step: z.int().min(1),
  count: z.int().min(1),
});
export type WorldWork = z.infer<typeof WorldWork>;

export const WISH_STAGES = ['queued', 'building', 'wrapped', 'delivered'] as const;

/** An audience wish, tracked one by one. */
export const AudienceWish = z.strictObject({
  id: WishId,
  playerId: PlayerId,
  toyId: ToyId,
  cityId: CityId,
  stage: z.enum(WISH_STAGES),
  /** Where it is while building. */
  station: StationId.nullable(),
  /** 0 to 1 across its whole route. */
  progress: z.number().min(0).max(1),
});
export type AudienceWish = z.infer<typeof AudienceWish>;

export const PendingReorder = z.strictObject({
  part: PartId,
  quantity: z.int().min(1),
  arrivesAtMinute: z.int().min(0),
});
export type PendingReorder = z.infer<typeof PendingReorder>;

/** The whole game. Plain data, so a copy of it is the game: a checkpoint, the shadow and tests all rely on that. */
export const GameState = z.strictObject({
  seed: z.int(),
  /** The seeded generator's state, a 32-bit unsigned integer. Every random draw reads and advances it. */
  rng: z.int().min(0).max(0xffffffff),
  /** What the game is made of. Held here so the state alone is enough to step it. */
  content: Content,
  /** Simulated minutes since December 1, 00:00. */
  minute: z.int().min(0),
  phase: Phase,
  speed: Speed,
  paused: z.boolean(),
  teams: z.array(TeamState),
  stations: z.array(StationState),
  reindeer: z.array(ReindeerState),
  /** Parts in stock. */
  inventory: z.partialRecord(PartId, z.int().min(0)),
  pendingReorders: z.array(PendingReorder),
  /** The toy given priority, if any. */
  priorityToyId: ToyId.nullable(),
  worldDemand: z.array(WorldDemand),
  worldWork: z.array(WorldWork),
  /** World wishes through their whole route, waiting for the sleigh: a count per toy and region. */
  worldWrapped: z.array(WorldDemand),
  audienceWishes: z.array(AudienceWish),
  /** Disasters waiting to land, one at a time. */
  disasterQueue: z.array(DisasterId),
  lastDisaster: DisasterId.nullable(),
  /** Fog threatens the route. It stays until the sleigh flies; only a reindeer that guides through fog can lead it. */
  fogThreat: z.boolean(),
  /** The open disaster round, or none. The clock is stopped while one is open. */
  round: OpenRound.nullable(),
  /** Every round that has closed, in order, with its outcome. */
  roundHistory: z.array(ClosedRound),
  /** Taps each player has put into rounds, for Top Helper. */
  helperTaps: HelperTaps,
  built: z.int().min(0),
  wrapped: z.int().min(0),
  delivered: z.int().min(0),
  /** The actions applied so far, so a replay from the seed is exact. */
  log: z.array(z.strictObject({ minute: z.int().min(0), action: Action })),
});
export type GameState = z.infer<typeof GameState>;
