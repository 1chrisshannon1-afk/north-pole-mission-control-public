import { z } from 'zod';
import { GameState, PlayerRecord } from '../contracts';
import type { Clock } from './clock';
import type { GameStore } from './store';

/** The one browser-storage key the game uses. */
export const CHECKPOINT_KEY = 'npmc.checkpoint';
/** The key of the roster: the elves who joined, kept beside the game so a restored game knows its players. */
export const ROSTER_KEY = 'npmc.roster';
/** How often the host saves, in real milliseconds. */
export const CHECKPOINT_MS = 1000;

/** What local storage holds: the state, with a version so a later build can refuse an older save. */
const Checkpoint = z.strictObject({ version: z.literal(1), state: GameState });

/** The part of `localStorage` the checkpoint uses, as a port. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** What loading found. A save that cannot be used is discarded and said so; it is never half-used. */
export type Restored =
  | { status: 'none' }
  | { status: 'restored'; state: GameState }
  | { status: 'discarded'; reason: string };

export function loadCheckpoint(storage: KeyValueStore): Restored {
  let raw: string | null;
  try {
    raw = storage.getItem(CHECKPOINT_KEY);
  } catch (error) {
    return { status: 'discarded', reason: `Storage could not be read: ${describe(error)}` };
  }
  if (raw === null) return { status: 'none' };
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { status: 'discarded', reason: 'The saved game is not valid JSON.' };
  }
  const parsed = Checkpoint.safeParse(json);
  if (!parsed.success) {
    return { status: 'discarded', reason: 'The saved game does not match this version.' };
  }
  return { status: 'restored', state: parsed.data.state };
}

/** Forgets the saved game and its roster, so the next stage that opens starts a new show. */
export function clearSaves(storage: KeyValueStore): void {
  for (const key of [CHECKPOINT_KEY, ROSTER_KEY]) {
    try {
      storage.removeItem(key);
    } catch {
      // Storage that cannot be written cannot hold a save either.
    }
  }
}

/** Writes the state; returns the reason it could not, such as a full or blocked storage. */
export function saveCheckpoint(storage: KeyValueStore, state: GameState): string | null {
  try {
    storage.setItem(CHECKPOINT_KEY, JSON.stringify({ version: 1, state }));
    return null;
  } catch (error) {
    return describe(error);
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export interface Checkpointer {
  stop(): void;
  /** Why the last save failed, or null when it worked. The screen shows it: a game that is not being saved says so. */
  error(): string | null;
  /** Hears `error` change. */
  onError(listener: () => void): () => void;
}

/** Saves the store's state every second, when it has changed since the last save. */
export function startCheckpointing(options: {
  store: GameStore;
  storage: KeyValueStore;
  clock: Clock;
  everyMs?: number;
}): Checkpointer {
  const { store, storage, clock, everyMs = CHECKPOINT_MS } = options;
  let saved: GameState | null = null;
  let error: string | null = null;
  const listeners = new Set<() => void>();
  const stop = clock.every(everyMs, () => {
    const state = store.getState();
    if (state === saved) return;
    const failure = saveCheckpoint(storage, state);
    if (failure === null) saved = state;
    if (failure !== error) {
      error = failure;
      for (const listener of [...listeners]) listener();
    }
  });
  return {
    stop,
    error: () => error,
    onError(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/**
 * The elves who joined this game. The game's state does not hold them (a wish carries only an id), so
 * a restored game keeps them here: without it the finale would count 0 elves and no Top Helper for a
 * show whose wishes and taps are all in the state. A roster that cannot be read is empty, never half-used.
 */
export function loadRoster(storage: KeyValueStore): PlayerRecord[] {
  try {
    const raw = storage.getItem(ROSTER_KEY);
    if (raw === null) return [];
    const parsed = z.array(PlayerRecord).safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

/** Writes the roster; returns the reason it could not, as `saveCheckpoint` does. */
export function saveRoster(
  storage: KeyValueStore,
  players: readonly PlayerRecord[],
): string | null {
  try {
    storage.setItem(ROSTER_KEY, JSON.stringify(players));
    return null;
  } catch (error) {
    return describe(error);
  }
}
