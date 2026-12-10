/**
 * Time, as a port: the loop and the checkpoint read it and schedule through it, so a test can drive
 * them with a fake one. The engine never sees it.
 */
export interface Clock {
  /**
   * Real milliseconds since the epoch. Round deadlines are read on phones, which share no other
   * origin with the stage, so this must be wall time (a test's fake clock may start at 0).
   */
  now(): number;
  /** Calls `fn` every `ms` real milliseconds until the returned function is called. */
  every(ms: number, fn: () => void): () => void;
}

/** The browser's clock. */
export function browserClock(): Clock {
  return {
    now: () => Date.now(),
    every(ms, fn) {
      const id = setInterval(fn, ms);
      return () => {
        clearInterval(id);
      };
    },
  };
}
