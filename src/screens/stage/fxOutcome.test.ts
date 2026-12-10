import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../../contracts';
import { content } from '../../content';
import { createFx, type FxSettings } from '../../fx';
import { createStore, type GameStore } from '../../showrunner';
import { createGame, forecast, step, tuningValue } from '../../sim-core';

const DAY = 24 * 60;

/**
 * Play a whole game from one seed with the effects fed from the store's event bus, and give back the
 * final state, every event, and what the effects were left holding. The events are frozen, so an
 * effect that wrote to one would throw.
 */
function play(settings: Partial<FxSettings>) {
  const fx = createFx({ settings });
  const seen: GameEvent[] = [];
  const listen = (store: GameStore) =>
    store.onEvent((event) => {
      seen.push(event);
      fx.handle(Object.freeze({ ...event }));
    });
  const running = createStore({ ...createGame(content, 1224), phase: 'running' as const });
  listen(running);
  const days = tuningValue(content, 'christmasEveDay') - tuningValue(content, 'firstDay');
  for (let minute = 0; minute < days * DAY; minute += 30) {
    running.advance(30);
    fx.tick(16);
  }
  // The showrunner moves the game to Christmas Eve; the launch is the one action left.
  const store = createStore({ ...running.getState(), phase: 'christmasEve' as const });
  listen(store);
  store.dispatch({ type: 'launch' });
  return { state: store.getState(), seen, fx };
}

describe('turning effects off changes no game outcome', () => {
  it('the same seed ends in the same state, with the same events, effects on, off, low power or reduced', () => {
    const on = play({});
    const off = play({ effects: false });
    const low = play({ lowPower: true });
    const reduced = play({ reducedMotion: true });
    expect(on.seen.length).toBeGreaterThan(0);
    expect(on.seen.some((e) => e.type === 'christmasOutcome')).toBe(true);
    for (const other of [off, low, reduced]) {
      expect(other.state).toEqual(on.state);
      expect(other.seen).toEqual(on.seen);
    }
    // The effects did run in one and not in the other, so the comparison means something.
    expect(on.fx.view().flakes.length).toBeGreaterThan(0);
    expect(off.fx.view().flakes).toHaveLength(0);
  });

  it('what the effects do never reaches the engine: a forecast is the same before and after', () => {
    const start = createGame(content, 1224);
    const before = forecast(start);
    const fx = createFx();
    for (const e of step(start, DAY).events) fx.handle(e);
    expect(forecast(start)).toEqual(before);
  });
});
