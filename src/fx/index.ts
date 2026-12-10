// fx: stage effects driven by events (snow, confetti, walkers, flashes). Imports contracts only.
// It is handed events and the time between frames, never the game's state.
export { FxLayer } from './FxLayer';
export type {
  DescribeTakeover,
  PaletteSource,
  ReadWalkers,
  RenderMascot,
  Subscribe,
  TakeoverText,
} from './FxLayer';
export { draw, WALKER_REACH } from './draw';
export type { Canvas2D, Palette } from './draw';
export {
  createFx,
  DEFAULT_SETTINGS,
  FULL_LIMITS,
  limitsFor,
  LOW_POWER_LIMITS,
  OFF_LIMITS,
  REDUCED_LIMITS,
  TAKEOVER_MS,
} from './model';
export type { Fx, FxLimits, FxOptions, FxSettings, FxView, Takeover } from './model';
export { MAX_WALKERS } from './walkers';
export type { Walker, WalkerScene, WalkerSpots, WalkerWish } from './walkers';
