import { useMemo, useSyncExternalStore } from 'react';
import type { GameState } from '../contracts';
import { sliceReader, type Equals, type GameStore } from './store';

/**
 * Reads one slice of the game. The component re-renders when that slice changes, by `equals`
 * (`Object.is` unless given), and not when anything else in the state does. Pass a `selector`
 * defined outside the component, or memoized: a new function each render starts the slice afresh.
 */
export function useSlice<T>(
  store: GameStore,
  selector: (state: GameState) => T,
  equals: Equals<T> = Object.is,
): T {
  const read = useMemo(() => sliceReader(store, selector, equals), [store, selector, equals]);
  return useSyncExternalStore(store.subscribe, read);
}
