import { useEffect, useRef, useState } from 'react';
import { PlayerRecord } from '../../contracts';
import { applyCommandsOnce, type Room, type RoomService } from '../../room';
import type { GameStore, Show } from '../../showrunner';
import { withPlayer } from './lobbyModel';
import type { LobbyRoom } from './Lobby';

export interface StageRoom {
  room: LobbyRoom;
  /** Every elf that has joined, in the order they joined. */
  players: readonly PlayerRecord[];
  /** The last thing the room refused or failed to do, in words, or null. Shown, never swallowed. */
  problem: string | null;
}

/** How long a warning stays on the screen, in real milliseconds, before it clears (until it happens again). */
export const PROBLEM_MS = 6000;

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Opens the show's room as its host and wires it to the showrunner: a player who joins is told to the
 * showrunner and the lobby, a command goes to the showrunner once, and the public snapshot is
 * published whenever someone joins, a command lands or the phase changes. A player whose name does not pass the
 * `PlayerName` schema (typed names included, the profanity filter too) is refused and said so. The room is closed when the screen leaves.
 */
export function useStageRoom(input: {
  service: RoomService;
  show: Show;
  store: GameStore;
  /** Keeps a joined elf with the game's save, so a stage that restarts mid-show still knows them. */
  remember?: (player: PlayerRecord) => void;
}): StageRoom {
  const { service, show, store, remember } = input;
  const [room, setRoom] = useState<LobbyRoom>({ status: 'opening' });
  const [players, setPlayers] = useState<readonly PlayerRecord[]>(() => show.roster());
  const [problem, setProblemNow] = useState<string | null>(null);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // A refusal or a dropped message is said once and clears after a few seconds; a repeat says it again.
  const setProblem = (text: string): void => {
    clearTimeout(clearTimer.current);
    setProblemNow(text);
    clearTimer.current = setTimeout(() => {
      setProblemNow(null);
    }, PROBLEM_MS);
  };
  useEffect(
    () => () => {
      clearTimeout(clearTimer.current);
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    let opened: Room | null = null;
    const stops: (() => void)[] = [];

    service
      .create()
      .then((created) => {
        if (!alive) {
          created.close();
          return;
        }
        opened = created;
        const publish = () => {
          created.publish(show.snapshot()).catch((error: unknown) => {
            if (alive) setProblem(`The phones could not be updated: ${reason(error)}`);
          });
        };
        stops.push(
          applyCommandsOnce(created, (command) => {
            show.handle(command);
            publish();
          }),
          created.onPlayer((player) => {
            if (!PlayerRecord.safeParse(player).success) {
              setProblem('A phone joined with a name the room does not keep, and was refused.');
              return;
            }
            show.join(player);
            remember?.(player);
            setPlayers((known) => withPlayer(known, player));
            publish();
          }),
          created.onError((error) => {
            setProblem(`The room dropped a message: ${error.detail}`);
          }),
          store.subscribeSlice((state) => state.phase, publish),
          // A round opens, moves to "too slow" and closes on the clock, not on a command: tell the phones.
          store.subscribeSlice((state) => state.round?.phase ?? state.roundHistory.length, publish),
          // The flight tells the phones city by city: each ping, and the end, is a new snapshot.
          show.subscribe(publish),
        );
        setRoom({ status: 'open', roomId: created.roomId });
        publish();
      })
      .catch((error: unknown) => {
        if (alive) setRoom({ status: 'failed', problem: reason(error) });
      });

    return () => {
      alive = false;
      for (const stop of stops) stop();
      opened?.close();
    };
  }, [service, show, store, remember]);

  return { room, players, problem };
}
