// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import type { GameState } from '../contracts';
import { createStore, shallowEqual } from './store';
import { runningGame } from './testing';
import { useSlice } from './useSlice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const minute = (s: GameState) => s.minute;
const paused = (s: GameState) => s.paused;
const speed = (s: GameState) => s.speed;
const stock = (s: GameState) => s.inventory;

describe('a panel on a slice of the game', () => {
  let root: Root | null = null;
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
  });

  it('re-renders only when its own slice changes', () => {
    const store = createStore(runningGame());
    const renders = { clock: 0, pause: 0, speed: 0, stock: 0 };
    function Clock() {
      renders.clock++;
      return <p id="clock">{useSlice(store, minute)}</p>;
    }
    function Pause() {
      renders.pause++;
      return <p id="pause">{String(useSlice(store, paused))}</p>;
    }
    function Speed() {
      renders.speed++;
      return <p id="speed">{useSlice(store, speed)}</p>;
    }
    function Stock() {
      renders.stock++;
      // Every step makes a new inventory object; the slice is equal while the counts are.
      return <p id="stock">{Object.keys(useSlice(store, stock, shallowEqual)).length}</p>;
    }
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() =>
      root?.render(
        <>
          <Clock />
          <Pause />
          <Speed />
          <Stock />
        </>,
      ),
    );
    expect(renders).toEqual({ clock: 1, pause: 1, speed: 1, stock: 1 });

    // Time passes with nothing built (stations are idle in the first minutes of a tiny step).
    for (let tick = 0; tick < 20; tick++) act(() => void store.advance(1));
    expect(host.querySelector('#clock')?.textContent).toBe('20');
    expect(renders.clock).toBe(21);
    expect(renders.pause).toBe(1);
    expect(renders.speed).toBe(1);

    act(() => void store.dispatch({ type: 'pause', paused: true }));
    expect(renders.pause).toBe(2);
    expect(host.querySelector('#pause')?.textContent).toBe('true');
    expect(renders.clock).toBe(21);
    expect(renders.speed).toBe(1);

    act(() => void store.dispatch({ type: 'setSpeed', speed: 10 }));
    expect(renders.speed).toBe(2);
    expect(renders.pause).toBe(2);
  });

  it('leaves a panel alone when a changed object holds the same members', () => {
    const store = createStore(runningGame());
    let renders = 0;
    const same = (s: GameState) => ({ stations: s.stations.length });
    function Panel() {
      renders++;
      return <p>{useSlice(store, same, shallowEqual).stations}</p>;
    }
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(<Panel />));
    for (let tick = 0; tick < 10; tick++) act(() => void store.advance(1));
    expect(renders).toBe(1);
  });
});
