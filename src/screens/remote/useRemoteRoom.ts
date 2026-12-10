import { useCallback, useEffect, useRef, useState } from 'react';
import type { Command, PublicSnapshot, RemoteBody } from '../../contracts';
import { newCommandId, type Room, type RoomService } from '../../room';

/**
 * Where the remote's link to the stage stands.
 * - `connecting`: opening the room, or opening it again after the phone woke.
 * - `waiting`: in the room, and the stage has published nothing yet.
 * - `live`: the latest snapshot is on screen.
 * - `offline`: the phone has no network; what is shown is the last thing it saw.
 * - `failed`: the room could not be opened; `problem` says why.
 */
export type Link = 'connecting' | 'waiting' | 'live' | 'offline' | 'failed';

export interface RemoteRoom {
  link: Link;
  snapshot: PublicSnapshot | null;
  /** The last thing that went wrong, in words, or null. Shown, never swallowed. */
  problem: string | null;
  /** Sends a command stamped with the remote's key. Resolves false, and sets `problem`, when it did not go. */
  send: (body: RemoteBody) => Promise<boolean>;
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Joins the room as the remote and follows its snapshot. A remote does not take a place as a player:
 * it only reads the snapshot and sends commands, each carrying `remoteKey`, which the host checks.
 * When the page comes back to the front or the network returns, the room is opened again.
 */
export function useRemoteRoom(input: {
  service: RoomService;
  roomId: string;
  remoteKey: string;
  clock?: () => number;
}): RemoteRoom {
  const { service, roomId, remoteKey, clock = Date.now } = input;
  const [link, setLink] = useState<Link>('connecting');
  const [snapshot, setSnapshot] = useState<PublicSnapshot | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const roomRef = useRef<Room | null>(null);

  useEffect(() => {
    let alive = true;
    let room: Room | null = null;
    service
      .join(roomId)
      .then((opened) => {
        if (!alive) {
          opened.close();
          return;
        }
        room = opened;
        roomRef.current = opened;
        opened.onSnapshot((next) => {
          setSnapshot(next);
          setLink('live');
          setProblem(null);
        });
        opened.onError((error) => {
          setProblem(error.detail);
        });
        setLink((was) => (was === 'connecting' ? 'waiting' : was));
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setLink('failed');
        setProblem(`Could not reach the stage: ${reason(error)}`);
      });
    return () => {
      alive = false;
      room?.close();
      roomRef.current = null;
    };
  }, [service, roomId, attempt]);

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
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const send = useCallback(
    async (body: RemoteBody): Promise<boolean> => {
      const room = roomRef.current;
      if (room === null) {
        setProblem('Not connected to the stage yet. Try again in a moment.');
        return false;
      }
      const command: Command = {
        ...body,
        id: newCommandId(),
        uid: room.uid,
        ts: clock(),
        key: remoteKey,
      };
      try {
        await room.send(command);
        setProblem(null);
        return true;
      } catch (error) {
        setProblem(`That was not sent: ${reason(error)}`);
        return false;
      }
    },
    [remoteKey, clock],
  );

  return { link, snapshot, problem, send };
}
