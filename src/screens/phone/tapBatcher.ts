import { HELP_FIX_MAX_TAPS } from '../../contracts';

/** A phone sends its HELP FIX IT taps at most this often, so 60 phones stay inside Firestore's write limits. */
export const TAP_BATCH_MS = 300;

export interface TapBatcher {
  /** Count one tap on the round. The first tap of a quiet spell starts the batch window. */
  tap(roundId: string): void;
  /** Send what is waiting now, without waiting for the window. */
  flush(): void;
  /** Stop: the taps still waiting are dropped, and reported through `onLost`. */
  close(): void;
}

/**
 * Batches taps into `helpFix` sends: one send per window, carrying the count, never more than
 * HELP_FIX_MAX_TAPS in one. A send that fails or throws is reported with its taps through `onLost`,
 * never dropped quietly.
 */
export function createTapBatcher(input: {
  /** Resolves true when the host's room took the command, false when it did not. */
  send: (roundId: string, taps: number) => Promise<boolean>;
  onLost: (taps: number) => void;
  windowMs?: number;
}): TapBatcher {
  const { send, onLost, windowMs = TAP_BATCH_MS } = input;
  let roundId: string | null = null;
  let waiting = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const schedule = () => {
    timer ??= setTimeout(flush, windowMs);
  };

  function flush(): void {
    clearTimeout(timer);
    timer = undefined;
    if (roundId === null || waiting === 0) return;
    const taps = Math.min(waiting, HELP_FIX_MAX_TAPS);
    waiting -= taps;
    send(roundId, taps).then(
      (sent) => {
        if (!sent) onLost(taps);
      },
      () => {
        onLost(taps);
      },
    );
    if (waiting > 0) schedule();
  }

  return {
    tap(round) {
      // Taps never ride on another round's id: the old round's batch goes first.
      if (roundId !== null && roundId !== round && waiting > 0) flush();
      roundId = round;
      waiting += 1;
      schedule();
    },
    flush,
    close() {
      clearTimeout(timer);
      timer = undefined;
      if (waiting > 0) onLost(waiting);
      waiting = 0;
    },
  };
}
