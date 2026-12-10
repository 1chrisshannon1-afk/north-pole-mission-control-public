import { useCallback, useEffect, useRef, useState } from 'react';
import type { Command } from '../../contracts';
import { newCommandId } from '../../room';
import { createTapBatcher, type TapBatcher } from './tapBatcher';
import type { Link } from './usePhoneRoom';

/** True when taps sent now would not reach the stage, so the phone says so instead of counting them. */
export const stageOutOfReach = (link: Link): boolean =>
  link === 'offline' || link === 'failed' || link === 'refused';

export interface HelpFix {
  /** One tap on HELP FIX IT for the round. */
  tap: (roundId: string) => void;
  /** Taps that did not reach the stage since the last one that did. Shown, never swallowed. */
  lost: number;
}

/** Turns taps into batched `helpFix` commands from this player, and counts the ones the room lost. */
export function useHelpFix(input: {
  send: (command: Command) => Promise<boolean>;
  uid: string;
  link: Link;
  clock: () => number;
}): HelpFix {
  const { send, uid, link, clock } = input;
  const [lost, setLost] = useState(0);
  const batcher = useRef<TapBatcher | null>(null);
  const latest = useRef({ send, uid, clock });
  useEffect(() => {
    latest.current = { send, uid, clock };
  }, [send, uid, clock]);

  useEffect(() => {
    const made = createTapBatcher({
      send: async (roundId, taps) => {
        const sent = await latest.current.send({
          id: newCommandId(),
          uid: latest.current.uid,
          ts: latest.current.clock(),
          type: 'helpFix',
          payload: { roundId, taps },
        });
        if (sent) setLost(0);
        return sent;
      },
      onLost: (taps) => {
        setLost((n) => n + taps);
      },
    });
    batcher.current = made;
    return () => {
      made.close();
      batcher.current = null;
    };
  }, []);

  const tap = useCallback(
    (roundId: string) => {
      if (stageOutOfReach(link)) {
        setLost((n) => n + 1);
        return;
      }
      batcher.current?.tap(roundId);
    },
    [link],
  );

  return { tap, lost };
}
