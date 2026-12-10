/** What the writer needs from the outside, so a test can drive the clock. */
export interface SnapshotWriterOptions<T> {
  /** Stores one snapshot. A rejection reaches the callers whose snapshot it carried. */
  write: (snapshot: T) => Promise<void>;
  /** The least time between two writes. */
  intervalMs: number;
  now: () => number;
  setTimer: (run: () => void, ms: number) => unknown;
  clearTimer: (timer: unknown) => void;
}

export interface SnapshotWriter<T> {
  /**
   * Queue a snapshot. Resolves when it is stored, or at once when it equals the last one stored or
   * queued. A snapshot that a newer one replaced before its turn resolves with the newer one's write.
   */
  push(snapshot: T): Promise<void>;
  /** Drop what is queued without writing it; the waiting callers resolve. */
  stop(): void;
}

interface Waiter {
  resolve: () => void;
  reject: (error: unknown) => void;
}

/**
 * The snapshot is written at most once per interval, and only when it changed (architecture, "The
 * room"). The first change goes out at once; changes inside the interval collapse into one write
 * of the newest, made when the interval is over.
 */
export function createSnapshotWriter<T>(options: SnapshotWriterOptions<T>): SnapshotWriter<T> {
  let lastWrittenAt = Number.NEGATIVE_INFINITY;
  let lastKey: string | null = null;
  let queued: { snapshot: T; key: string } | null = null;
  let waiters: Waiter[] = [];
  let timer: unknown = null;

  const flush = (): void => {
    if (queued === null) return;
    const { snapshot, key } = queued;
    const done = waiters;
    queued = null;
    waiters = [];
    lastWrittenAt = options.now();
    lastKey = key;
    options.write(snapshot).then(
      () => {
        for (const waiter of done) waiter.resolve();
      },
      (error: unknown) => {
        // Not stored, so the same snapshot is worth sending again.
        if (lastKey === key) lastKey = null;
        for (const waiter of done) waiter.reject(error);
      },
    );
  };

  function stop(): void {
    if (timer !== null) options.clearTimer(timer);
    timer = null;
    queued = null;
    const done = waiters;
    waiters = [];
    for (const waiter of done) waiter.resolve();
  }

  const schedule = (): void => {
    if (timer !== null) return;
    const wait = lastWrittenAt + options.intervalMs - options.now();
    if (wait <= 0) {
      flush();
      return;
    }
    timer = options.setTimer(() => {
      timer = null;
      flush();
    }, wait);
  };

  return {
    push(snapshot) {
      const key = JSON.stringify(snapshot);
      if (key === queued?.key) return Promise.resolve();
      if (key === lastKey) {
        // Back to what is already stored: whatever was queued after it no longer needs sending.
        if (queued !== null) stop();
        return Promise.resolve();
      }
      queued = { snapshot, key };
      const result = new Promise<void>((resolve, reject) => {
        waiters.push({ resolve, reject });
      });
      schedule();
      return result;
    },
    stop,
  };
}
