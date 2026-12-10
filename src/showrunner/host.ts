import type { Content, GameState, PlayerRecord } from '../contracts';
import { createGame } from '../sim-core';
import { createShadow, type Shadow } from './shadow';
import type { Clock } from './clock';
import {
  loadCheckpoint,
  loadRoster,
  ROSTER_KEY,
  saveRoster,
  startCheckpointing,
  type Checkpointer,
  type KeyValueStore,
} from './checkpoint';
import { createHostLoop, type HostLoop } from './loop';
import { createStore, type GameStore } from './store';

export interface Host {
  store: GameStore;
  loop: HostLoop;
  checkpoint: Checkpointer;
  /** The do-nothing game, whose forecast is the ghost line. */
  shadow: Shadow;
  /** How the game began: restored from a save, new, or new because the save could not be used. */
  began: { kind: 'restored' } | { kind: 'new' } | { kind: 'discarded'; reason: string };
  /** The elves of the restored game, in the order they joined; empty for a new one. */
  roster: readonly PlayerRecord[];
  /** Keeps an elf who has joined beside the game's save, so a restored game knows them. Once per elf. */
  remember: (player: PlayerRecord) => void;
  stop(): void;
}

/**
 * Starts the host: restores the saved game if there is one, otherwise creates one from the seed,
 * then runs the loop and the checkpoint on the given clock. A new game begins in `phase`
 * ('lobby' unless told otherwise); a restored one keeps the phase it was saved in.
 */
export function startHost(options: {
  content: Content;
  seed: number;
  storage: KeyValueStore;
  clock: Clock;
  phase?: GameState['phase'];
}): Host {
  const { content, seed, storage, clock, phase = 'lobby' } = options;
  const saved = loadCheckpoint(storage);
  // A save from an older build can lack a tuning number this build reads, and reading it would throw:
  // such a save is set aside like any other unusable one. (A save whose numbers differ is still restored.)
  // A show that already reached its finale is over: opening the stage again starts a new one.
  const finished = saved.status === 'restored' && saved.state.phase === 'finale';
  const loaded: ReturnType<typeof loadCheckpoint> = finished
    ? { status: 'none' }
    : saved.status === 'restored' &&
        Object.keys(content.tuning).some((key) => !(key in saved.state.content.tuning))
      ? {
          status: 'discarded',
          reason: 'It was made by an older version of the game.',
        }
      : saved;
  const began: Host['began'] =
    loaded.status === 'restored'
      ? { kind: 'restored' }
      : loaded.status === 'discarded'
        ? { kind: 'discarded', reason: loaded.reason }
        : { kind: 'new' };
  const initial =
    loaded.status === 'restored' ? loaded.state : { ...createGame(content, seed), phase };
  const store = createStore(initial);
  // The shadow replays the log from the game's beginning: a restored game's beginning is its seed.
  const shadow = createShadow(
    store,
    loaded.status === 'restored'
      ? {
          ...createGame(initial.content, initial.seed),
          phase: initial.phase === 'lobby' ? 'lobby' : 'running',
        }
      : initial,
  );
  // The roster belongs to the game it was saved with: a new game starts with nobody.
  const roster: PlayerRecord[] = loaded.status === 'restored' ? loadRoster(storage) : [];
  if (loaded.status !== 'restored') {
    try {
      storage.removeItem(ROSTER_KEY);
    } catch {
      // Storage that cannot be written is the checkpoint's to report.
    }
  }
  const loop = createHostLoop({ store, clock });
  const checkpoint = startCheckpointing({ store, storage, clock });
  loop.start();
  return {
    store,
    loop,
    checkpoint,
    shadow,
    began,
    roster: [...roster],
    remember(player) {
      const at = roster.findIndex((known) => known.uid === player.uid);
      if (at === -1) roster.push(player);
      else roster[at] = player;
      saveRoster(storage, roster);
    },
    stop() {
      loop.stop();
      checkpoint.stop();
    },
  };
}
