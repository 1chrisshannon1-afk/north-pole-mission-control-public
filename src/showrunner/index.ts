// showrunner: runs the show (phases, the host loop, world wishes, the Grinch, the disaster queue,
// per-phone limits, the shadow timeline, rewind, checkpoints). Imports contracts and sim-core.

export { browserClock, type Clock } from './clock';
export { createStore, shallowEqual, type Equals, type GameStore } from './store';
export { createHostLoop, FRAME_MS, MAX_FRAME_MS, type HostLoop } from './loop';
export {
  CHECKPOINT_KEY,
  CHECKPOINT_MS,
  clearSaves,
  loadCheckpoint,
  loadRoster,
  ROSTER_KEY,
  saveRoster,
  saveCheckpoint,
  startCheckpointing,
  type Checkpointer,
  type KeyValueStore,
  type Restored,
} from './checkpoint';
export { drawDisaster } from './chaos';
export { createShadow, type Shadow } from './shadow';
export { startHost, type Host } from './host';
export { useSlice } from './useSlice';
export { buildSnapshot, dayOf, WORLD_PLAYER } from './snapshot';
export { createShow, IGNORED_REASONS, type Handled, type IgnoredReason, type Show } from './show';
export { flightProgress, pingTime, type FlightProgress } from './flight';
export { buildEnding, type Ending } from './ending';
