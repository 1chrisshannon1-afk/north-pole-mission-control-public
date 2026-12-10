import { tuningValue } from '../sim-core';
import type { Clock } from './clock';
import type { GameStore } from './store';

const MINUTES_PER_DAY = 24 * 60;

/** How often the loop looks at the clock, in real milliseconds. */
export const FRAME_MS = 100;
/**
 * The most real time one frame may account for. A tab in the background is throttled, and on
 * coming back it must not fast-forward the show: the time beyond this is dropped and counted in
 * `lostMs`, so the screen can say so.
 */
export const MAX_FRAME_MS = 1000;

export interface HostLoop {
  start(): void;
  stop(): void;
  /** Real milliseconds the loop dropped because a frame came too late. */
  lostMs(): number;
}

/**
 * Drives `advance` from the injected clock. At speed 1 a simulated day takes the tuning number
 * `secondsPerDay` real seconds; speeds 10 and 60 multiply that. Time passes only while the show is
 * running and not paused. Whole minutes are counted exactly: the fraction a frame cannot use is
 * kept for the next one, so the total depends on the real time and the speed, not on the frame rate.
 */
export function createHostLoop(options: {
  store: GameStore;
  clock: Clock;
  frameMs?: number;
}): HostLoop {
  const { store, clock, frameMs = FRAME_MS } = options;
  let cancel: (() => void) | null = null;
  let last = 0;
  /** Simulated minutes owed, in units of 1/(secondsPerDay × 1000) of a minute. */
  let owed = 0;
  let lost = 0;

  const frame = (): void => {
    const now = clock.now();
    const elapsed = Math.max(0, now - last);
    last = now;
    const counted = Math.min(elapsed, MAX_FRAME_MS);
    lost += elapsed - counted;
    const state = store.getState();
    // The clock stands still while a disaster round is open.
    if (state.phase !== 'running' || state.paused || state.round !== null) return;
    const msPerDay = tuningValue(state.content, 'secondsPerDay') * 1000;
    owed += counted * state.speed * MINUTES_PER_DAY;
    const whole = Math.floor(owed / msPerDay);
    owed -= whole * msPerDay;
    if (whole > 0) store.advance(whole);
  };

  return {
    start() {
      if (cancel !== null) return;
      last = clock.now();
      cancel = clock.every(frameMs, frame);
    },
    stop() {
      cancel?.();
      cancel = null;
    },
    lostMs: () => lost,
  };
}
