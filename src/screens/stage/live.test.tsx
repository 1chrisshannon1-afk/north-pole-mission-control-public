// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../content';
import { createStore, startHost } from '../../showrunner';
import { createGame, isRejected } from '../../sim-core';
import { StrictMode } from 'react';
import { fakeRoomService } from './fakeRoom';
import { MissionControl } from './MissionControl';
import { StageScreen } from './StageScreen';
import { ALERTS_KEPT, FORECAST_MS, useLiveScene } from './useLiveScene';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const JOIN = 'https://example.test/join';

describe('Mission Control on the live store', () => {
  let root: Root | null = null;
  let host: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement('div');
    document.body.append(host);
  });
  afterEach(() => {
    act(() => root?.unmount());
    root = null;
    host.remove();
    vi.useRealTimers();
  });

  function mount(store: ReturnType<typeof createStore>) {
    function Live() {
      return <MissionControl scene={useLiveScene(store)} joinUrl={JOIN} />;
    }
    root = createRoot(host);
    act(() => root?.render(<Live />));
  }

  it('moves the date as the game plays and reads Readiness from the forecast', () => {
    const store = createStore({ ...createGame(content, 1), phase: 'running' });
    mount(store);
    expect(host.textContent).toContain('Dec 1 ·');
    expect(host.textContent).toMatch(/CHRISTMAS READINESS.*\d+%/);
    act(() => {
      store.advance(3 * 24 * 60);
    });
    expect(host.textContent).toContain('Dec 4 ·');
  });

  it('puts a wish on the ticker the moment the store has it', () => {
    const store = createStore({ ...createGame(content, 1), phase: 'running' });
    mount(store);
    const onTicker = () =>
      host.querySelectorAll('.np-mc__wishes .np-ticker__lane:not([aria-hidden]) .np-ticker__item');
    expect(onTicker()).toHaveLength(0);
    act(() => {
      const result = store.dispatch({
        type: 'addWish',
        playerId: 'p1',
        toyId: 'drone',
        cityId: 'denver',
      });
      expect(isRejected(result)).toBe(false);
    });
    expect(onTicker()).toHaveLength(1);
    expect(onTicker()[0]?.textContent).toContain('Denver');
  });

  it('keeps the forecast fresh once a second and the alert feed to its limit', () => {
    const store = createStore({ ...createGame(content, 1), phase: 'running' });
    mount(store);
    const before = host.textContent;
    act(() => {
      for (let i = 0; i < ALERTS_KEPT + 5; i++) store.advance(60);
      vi.advanceTimersByTime(FORECAST_MS);
    });
    expect(host.textContent).not.toBe(before);
    expect(
      host.querySelectorAll('[aria-label="Alert feed"] ul:not([aria-hidden]) li').length,
    ).toBeLessThanOrEqual(ALERTS_KEPT);
  });
});

const idleClock = { now: () => 0, every: () => () => undefined };
const memoryStorage = () => {
  const items = new Map<string, string>();
  return {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  };
};

describe('the stage route', () => {
  it('opens in the lobby, shows Mission Control once started, in strict mode too, and stops its loop on leaving', () => {
    vi.useFakeTimers();
    const el = document.createElement('div');
    document.body.append(el);
    const root = createRoot(el);
    act(() => {
      root.render(
        <StrictMode>
          <StageScreen service={fakeRoomService().service} />
        </StrictMode>,
      );
    });
    expect(el.querySelector('.np-lobby')).not.toBeNull();
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }));
    });
    expect(el.textContent).toContain('NORTH POLE MISSION CONTROL');
    expect(el.textContent).toContain('Dec 1 ·');
    const day = () => /Dec (\d+) ·/.exec(el.textContent)?.[1];
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(Number(day())).toBeGreaterThan(1);
    act(() => {
      root.unmount();
    });
    expect(vi.getTimerCount()).toBe(0);
    el.remove();
    window.localStorage.clear();
    vi.useRealTimers();
  });
});

describe('the host starts a new game in the phase it is told', () => {
  it('lobby unless told otherwise, running when asked', () => {
    const base = { content, seed: 1, clock: idleClock };
    const lobby = startHost({ ...base, storage: memoryStorage() });
    const live = startHost({ ...base, storage: memoryStorage(), phase: 'running' });
    expect([lobby.store.getState().phase, live.store.getState().phase]).toEqual([
      'lobby',
      'running',
    ]);
    lobby.stop();
    live.stop();
  });
});

describe('no screen mutates state (boundary rule)', () => {
  it('only StageScreen reaches the store to dispatch; none advances time or imports the engine that applies actions', () => {
    const files = import.meta.glob<string>(['./*.ts', './*.tsx', '!./*.test.*'], {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(files).length).toBeGreaterThan(5);
    for (const [file, text] of Object.entries(files)) {
      // The controls send actions through the `dispatch` prop that StageScreen hands them.
      const forbidden = file === './StageScreen.tsx' ? /\.advance\(/ : /\.(dispatch|advance)\(/;
      expect(text, file).not.toMatch(forbidden);
      expect(text, file).not.toMatch(/\b(apply|step)\b[^;]*from '..\/..\/sim-core'/);
    }
  });
});
