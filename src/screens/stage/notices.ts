import { useEffect, useState } from 'react';
import type { Host } from '../../showrunner';

/** How often the dropped time is read again, in real milliseconds. */
export const NOTICE_MS = 1000;

/** Dropped time under this is not worth a warning: a hiccup, not a tab that fell behind. */
export const NOTICE_MIN_LOST_MS = 1000;

/** How long a warning about dropped time stays up after the last time it grew, in real milliseconds. */
export const NOTICE_LOST_SHOWN_MS = 10_000;

/** Something the screen must say because the game is not in its normal state (ground rule 7). */
export interface Notice {
  id: 'save-discarded' | 'save-failed' | 'time-lost' | 'room-failed' | 'not-built';
  text: string;
}

/** What to tell the room about the host: a lost save, a save that cannot be written, time dropped. */
export function hostNotices(host: Host, error: string | null, lostMs: number): Notice[] {
  const notices: Notice[] = [];
  if (host.began.kind === 'discarded') {
    notices.push({
      id: 'save-discarded',
      text: `The saved game could not be used, so a new game started. ${host.began.reason}`,
    });
  }
  if (error !== null) {
    notices.push({
      id: 'save-failed',
      text: `This game is not being saved, so a refresh would lose it. ${error}`,
    });
  }
  if (lostMs >= NOTICE_MIN_LOST_MS) {
    notices.push({
      id: 'time-lost',
      text: `This tab fell behind, so ${String(Math.round(lostMs / 1000))} s of show time was skipped.`,
    });
  }
  return notices;
}

/** The notices for a running host, kept current: the save's error as it changes, dropped time each second. */
export function useHostNotices(host: Host): Notice[] {
  const [error, setError] = useState(() => host.checkpoint.error());
  const [lost, setLost] = useState(() => host.loop.lostMs());
  // The loss the warning was last raised for, and how many reads ago: the warning clears by itself.
  const [raised, setRaised] = useState(() => ({ lost: 0, reads: 0 }));
  useEffect(() => {
    const stop = host.checkpoint.onError(() => {
      setError(host.checkpoint.error());
    });
    const id = setInterval(() => {
      const now = host.loop.lostMs();
      setLost(now);
      setRaised((was) =>
        now - was.lost >= NOTICE_MIN_LOST_MS
          ? { lost: now, reads: 0 }
          : { lost: was.lost, reads: was.reads + 1 },
      );
    }, NOTICE_MS);
    return () => {
      stop();
      clearInterval(id);
    };
  }, [host]);
  const fresh = raised.lost > 0 && raised.reads * NOTICE_MS < NOTICE_LOST_SHOWN_MS;
  return hostNotices(host, error, fresh ? lost : 0);
}
