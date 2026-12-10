import { z } from 'zod';

/** The six kinds of part a toy is built from. */
export const PART_IDS = ['wood', 'plastic', 'electronics', 'fabric', 'paint', 'wrapping'] as const;
export const PartId = z.enum(PART_IDS);
export type PartId = z.infer<typeof PartId>;

/** The six stations of the production floor. */
export const STATION_IDS = [
  'woodshop',
  'electronics',
  'dollsAndPlush',
  'paintShop',
  'wrapping',
  'qualityCheck',
] as const;
export const StationId = z.enum(STATION_IDS);
export type StationId = z.infer<typeof StationId>;

/** The eight disasters of the product spec. */
export const DISASTER_IDS = [
  'blizzard',
  'elfFlu',
  'glitterShortage',
  'blitzenMissing',
  'noseFlicker',
  'toyCraze',
  'conveyorJam',
  'ovenBreaks',
] as const;
export const DisasterId = z.enum(DISASTER_IDS);
export type DisasterId = z.infer<typeof DisasterId>;

/** Toys, teams, reindeer, cities and players are named by the content or the room, not fixed here. */
export const ToyId = z.string().min(1);
export const TeamId = z.string().min(1);
export const ReindeerId = z.string().min(1);
export const CityId = z.string().min(1);
export const PlayerId = z.string().min(1);
/** The id world wishes carry. They are the show's own, so the phones never see them. */
export const WORLD_PLAYER = 'world';
export const WishId = z.string().min(1);

/** The speeds the clock can run at. */
export const SPEEDS = [1, 10, 60] as const;
export const Speed = z.union([z.literal(1), z.literal(10), z.literal(60)]);
export type Speed = z.infer<typeof Speed>;

/** The show's phases. */
export const PHASES = ['lobby', 'running', 'christmasEve', 'finale'] as const;
export const Phase = z.enum(PHASES);
export type Phase = z.infer<typeof Phase>;
