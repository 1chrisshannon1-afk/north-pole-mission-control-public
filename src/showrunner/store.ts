import type { Action, GameEvent, GameState } from '../contracts';
import { apply, isRejected, step, type ApplyResult } from '../sim-core';

/** How two readings of a slice are compared; a slice's listeners fire only when they differ. */
export type Equals<T> = (a: T, b: T) => boolean;

/** Equal when the same object, or plain objects and arrays whose members are the same objects. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => Object.hasOwn(right, key) && Object.is(left[key], right[key]))
  );
}

/**
 * The host's one copy of the game. Every change is `dispatch(action)`, applied by the engine; the
 * only other way the state moves is `advance`, which is time passing. Listeners hear about a change
 * once it is whole, and the events of a change reach the event bus after the state has been set.
 */
export interface GameStore {
  getState(): GameState;
  /** Applies one action. A rejected action leaves the state, listeners and bus untouched. */
  dispatch(action: Action): ApplyResult;
  /** Moves the show to another phase. Only the showrunner calls it; the engine has no action for it. */
  setPhase(phase: GameState['phase']): void;
  /** Sets the disasters waiting to land. Only the showrunner calls it. */
  setDisasterQueue(queue: GameState['disasterQueue']): void;
  /** Sets the open round, the closed ones and the helpers' taps. Only the showrunner calls it. */
  setRounds(rounds: Pick<GameState, 'round' | 'roundHistory' | 'helperTaps'>): void;
  /** Lets whole simulated minutes pass. */
  advance(simMinutes: number): GameEvent[];
  /** Hears every change of the state. */
  subscribe: (listener: () => void) => () => void;
  /** Hears a change of the slice `selector` reads, and only that: not every change of the state. */
  subscribeSlice<T>(
    selector: (state: GameState) => T,
    listener: (slice: T) => void,
    equals?: Equals<T>,
  ): () => void;
  /** The event bus: the feed, effects and sound each subscribe here and read nothing else. */
  onEvent(handler: (event: GameEvent) => void): () => void;
}

/** A reader of one slice that returns the same object while `equals` says it has not changed. */
export function sliceReader<T>(
  store: GameStore,
  selector: (state: GameState) => T,
  equals: Equals<T> = Object.is,
): () => T {
  let last = selector(store.getState());
  return () => {
    const next = selector(store.getState());
    if (!equals(last, next)) last = next;
    return last;
  };
}

export function createStore(initial: GameState): GameStore {
  let state = initial;
  const listeners = new Set<() => void>();
  const handlers = new Set<(event: GameEvent) => void>();

  const publish = (next: GameState, events: GameEvent[]): void => {
    state = next;
    for (const listener of [...listeners]) listener();
    for (const event of events) for (const handler of [...handlers]) handler(event);
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  return {
    getState: () => state,
    dispatch(action) {
      const result = apply(state, action);
      if (!isRejected(result)) publish(result.state, result.events);
      return result;
    },
    setPhase(phase) {
      if (state.phase !== phase) publish({ ...state, phase }, []);
    },
    setDisasterQueue(queue) {
      publish({ ...state, disasterQueue: [...queue] }, []);
    },
    setRounds(rounds) {
      publish({ ...state, ...rounds }, []);
    },
    advance(simMinutes) {
      if (simMinutes === 0) return [];
      const result = step(state, simMinutes);
      publish(result.state, result.events);
      return result.events;
    },
    subscribe,
    subscribeSlice(selector, listener, equals = Object.is) {
      let last = selector(state);
      return subscribe(() => {
        const next = selector(state);
        if (equals(last, next)) return;
        last = next;
        listener(next);
      });
    },
    onEvent(handler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
  };
}
