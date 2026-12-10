import { useEffect, useState } from 'react';
import type { GameEvent, GameState } from '../../contracts';
import type { GameStore, Shadow } from '../../showrunner';
import { useSlice } from '../../showrunner';
import { forecast } from '../../sim-core';
import type { MissionControlScene, Outcome } from './selectors';

/** How many events the alert feed keeps. */
export const ALERTS_KEPT = 12;
/** How often the forecast is read again, in real milliseconds. It runs a copy of the game to Christmas Eve. */
export const FORECAST_MS = 1000;

const wholeState = (state: GameState): GameState => state;

/**
 * What Mission Control draws, read from the host's store and nothing else: the state, a forecast
 * read again the moment an action lands and once a second for time passing, the latest events, and, given the shadow timeline, the ghost line: the
 * do-nothing game's forecast. It only reads; changing the game goes through the store's `dispatch`.
 */
export function useLiveScene(store: GameStore, shadow?: Shadow): MissionControlScene {
  const state = useSlice(store, wholeState);
  const [read, setRead] = useState(() => forecast(store.getState()));
  const ghostOf = (): number | null =>
    shadow === undefined ? null : forecast(shadow.getState()).readiness / 100;
  const [ghost, setGhost] = useState(ghostOf);
  const [alerts, setAlerts] = useState<GameEvent[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  // An action (or a change of phase) moves Readiness at once; the timer only covers time passing.
  const changed = `${String(state.log.length)}:${state.phase}`;
  const [seen, setSeen] = useState(changed);
  if (seen !== changed) {
    setSeen(changed);
    setRead(forecast(state));
    setGhost(ghostOf());
  }

  useEffect(() => {
    const id = setInterval(() => {
      setRead(forecast(store.getState()));
      setGhost(ghostOf());
    }, FORECAST_MS);
    return () => {
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ghostOf only reads `shadow`
  }, [store, shadow]);

  useEffect(
    () =>
      store.onEvent((event) => {
        setAlerts((old) => [event, ...old].slice(0, ALERTS_KEPT));
        if (event.type === 'christmasOutcome') setOutcome(event);
      }),
    [store],
  );

  return {
    state,
    readiness: read.readiness / 100,
    // Without a shadow timeline there is no reading, and the gauge says so.
    ghost,
    shortfalls: read.shortfalls,
    alerts,
    outcome,
  };
}
