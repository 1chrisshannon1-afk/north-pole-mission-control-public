import { useCallback, useEffect, useRef, useState } from 'react';
import type { Command, PlayerRecord, PublicSnapshot } from '../../contracts';
import type { Room, RoomService } from '../../room';

/**
 * Where the phone's link to the stage stands.
 * - `connecting`: opening the room, or opening it again after the phone woke.
 * - `waiting`: in the room, and the stage has published nothing yet.
 * - `live`: the latest snapshot is on screen.
 * - `offline`: the phone has no network; what is shown is the last thing it saw.
 * - `failed`: the room could not be opened; `problem` says why.
 * - `refused`: the stage is publishing but never counted this phone as a player.
 */
export type Link = 'connecting' | 'waiting' | 'live' | 'offline' | 'failed' | 'refused';

/** How long after announcing itself a phone waits for the stage to count it before it says it was refused. */
export const JOIN_GRACE_MS = 5000;

export interface PhoneRoom {
  link: Link;
  snapshot: PublicSnapshot | null;
  /** The last thing that went wrong, in words, or null. Shown, never swallowed. */
  problem: string | null;
  /** Ask the host to do something. Resolves false, and sets `problem`, when it could not be sent. */
  send: (command: Command) => Promise<boolean>;
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Joins the room as `player` and follows its snapshot. When the page comes back to the front, the
 * network returns or the browser restores the page from its cache, the room is opened again and the
 * player is re-announced, so the stage's latest snapshot arrives and the phone catches up. The last
 * snapshot stays on screen meanwhile, marked by `link`.
 */
export function usePhoneRoom(input: {
  service: RoomService;
  roomId: string;
  /** Null until the player has tapped Join. */
  player: PlayerRecord | null;
}): PhoneRoom {
  const { service, roomId, player } = input;
  const [link, setLink] = useState<Link>('connecting');
  const [snapshot, setSnapshot] = useState<PublicSnapshot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const roomRef = useRef<Room | null>(null);
  const latest = useRef<PublicSnapshot | null>(null);

  useEffect(() => {
    if (player === null) return;
    const alive = { current: true, still: () => alive.current };
    let room: Room | null = null;
    let grace: ReturnType<typeof setTimeout> | undefined;
    service
      .join(roomId)
      .then(async (opened) => {
        if (!alive.current) {
          opened.close();
          return;
        }
        room = opened;
        roomRef.current = opened;
        opened.onSnapshot((next) => {
          latest.current = next;
          setSnapshot(next);
          setLink((was) => (was === 'refused' && next.playerCount === 0 ? was : 'live'));
          setProblem(null);
        });
        opened.onError((error) => {
          setProblem(error.detail);
        });
        await opened.join(player);
        if (alive.still()) setLink((was) => (was === 'connecting' ? 'waiting' : was));
        // The stage counts every phone it accepts. Published and still at none, the phone was refused.
        grace = setTimeout(() => {
          if (!alive.current || latest.current === null || latest.current.playerCount > 0) return;
          setLink('refused');
          setProblem('The stage did not accept this phone. Reload the page and join again.');
        }, JOIN_GRACE_MS);
      })
      .catch((error: unknown) => {
        if (!alive.current) return;
        setLink('failed');
        setProblem(`Could not join the stage: ${reason(error)}`);
      });
    return () => {
      alive.current = false;
      clearTimeout(grace);
      room?.close();
      roomRef.current = null;
    };
  }, [service, roomId, player, attempt]);

  useEffect(() => {
    const reopen = () => {
      setLink((was) => (was === 'failed' ? 'connecting' : was));
      setAttempt((n) => n + 1);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') reopen();
    };
    const onOnline = () => {
      setLink((was) => (was === 'offline' ? 'connecting' : was));
      reopen();
    };
    const onOffline = () => {
      setLink('offline');
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reopen();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  const send = useCallback(async (command: Command): Promise<boolean> => {
    const room = roomRef.current;
    if (room === null) {
      setProblem('Not connected to the stage yet. Try again in a moment.');
      return false;
    }
    try {
      await room.send(command);
      return true;
    } catch (error) {
      setProblem(`That was not sent: ${reason(error)}`);
      return false;
    }
  }, []);

  return { link, snapshot, problem, send };
}
