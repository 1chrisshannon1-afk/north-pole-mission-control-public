import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../contracts';
import { createGame } from '../sim-core';
import { CHECKPOINT_KEY, loadCheckpoint, saveCheckpoint } from './checkpoint';
import { startHost } from './host';
import { createHostLoop } from './loop';
import { createStore } from './store';
import { fakeClock, memoryStorage, runningGame, workshop } from './testing';

const MINUTES_PER_REAL_SECOND_AT_1X = (24 * 60) / (workshop.tuning['secondsPerDay'] ?? 8);

function looped(game = runningGame()) {
  const clock = fakeClock();
  const store = createStore(game);
  const loop = createHostLoop({ store, clock });
  loop.start();
  return { clock, store, loop };
}

describe('the host loop on a fake clock', () => {
  it.each([1, 10, 60] as const)('at %i× it gives the expected simulated time', (speed) => {
    const { clock, store } = looped({ ...runningGame(), speed });
    for (let second = 1; second <= 5; second++) {
      clock.advance(1000);
      expect(store.getState().minute).toBe(second * MINUTES_PER_REAL_SECOND_AT_1X * speed);
    }
  });

  it('runs one simulated day in secondsPerDay seconds at 1×', () => {
    const { clock, store } = looped();
    clock.advance(8000);
    expect(store.getState().minute).toBe(24 * 60);
  });

  it('gives the same time however the real time is cut into frames', () => {
    const minuteAfter = (frameMs: number) => {
      const clock = fakeClock();
      const store = createStore(runningGame());
      createHostLoop({ store, clock, frameMs }).start();
      clock.advance(3000);
      return store.getState().minute;
    };
    expect(minuteAfter(6)).toBe(540);
    expect(minuteAfter(100)).toBe(540);
    expect(minuteAfter(1000)).toBe(540);
  });

  it('changes pace when setSpeed is dispatched', () => {
    const { clock, store } = looped();
    clock.advance(1000);
    store.dispatch({ type: 'setSpeed', speed: 10 });
    clock.advance(1000);
    expect(store.getState().minute).toBe(180 + 1800);
  });

  it('stands still while paused, and goes on when resumed', () => {
    const { clock, store } = looped();
    clock.advance(1000);
    store.dispatch({ type: 'pause', paused: true });
    clock.advance(5000);
    expect(store.getState().minute).toBe(180);
    store.dispatch({ type: 'pause', paused: false });
    clock.advance(1000);
    expect(store.getState().minute).toBe(360);
  });

  it('does not run outside the running phase', () => {
    const { clock, store } = looped(createGame(workshop, 1));
    clock.advance(5000);
    expect(store.getState().minute).toBe(0);
  });

  it('does not fast-forward after a late frame, and counts the real time it dropped', () => {
    let time = 0;
    let frame: () => void = () => undefined;
    const store = createStore(runningGame());
    const loop = createHostLoop({
      store,
      clock: {
        now: () => time,
        every: (_ms, fn) => {
          frame = fn;
          return () => undefined;
        },
      },
    });
    loop.start();
    time = 60_000;
    frame();
    expect(store.getState().minute).toBe(180);
    expect(loop.lostMs()).toBe(59_000);
  });

  it('stops when stopped', () => {
    const { clock, store, loop } = looped();
    clock.advance(1000);
    loop.stop();
    clock.advance(5000);
    expect(store.getState().minute).toBe(180);
  });
});

describe('the store', () => {
  it('applies an action through the engine and tells the bus its events', () => {
    const store = createStore(runningGame());
    const heard: GameEvent[] = [];
    store.onEvent((e) => heard.push(e));
    store.advance(24 * 60);
    expect(heard.some((e) => e.type === 'toyBuilt')).toBe(true);
    expect(store.dispatch({ type: 'cocoaBreak', teamId: 'jingle' })).toHaveProperty('state');
  });

  it('leaves everything alone when an action is rejected', () => {
    const store = createStore(runningGame());
    let calls = 0;
    store.subscribe(() => calls++);
    const before = store.getState();
    expect(store.dispatch({ type: 'launch' })).toEqual({ rejected: true, reason: 'notAllowedNow' });
    expect(store.getState()).toBe(before);
    expect(calls).toBe(0);
  });

  it('wakes a slice listener only when that slice changes', () => {
    const store = createStore(runningGame());
    const seen: boolean[] = [];
    store.subscribeSlice(
      (s) => s.paused,
      (paused) => seen.push(paused),
    );
    store.advance(60);
    store.dispatch({ type: 'setSpeed', speed: 10 });
    expect(seen).toEqual([]);
    store.dispatch({ type: 'pause', paused: true });
    expect(seen).toEqual([true]);
  });
});

describe('the checkpoint', () => {
  it('saves the game every second, once it has changed', () => {
    const clock = fakeClock();
    const storage = memoryStorage();
    const host = startHost({ content: workshop, seed: 1, storage, clock });
    host.store.dispatch({ type: 'setSpeed', speed: 10 });
    clock.advance(999);
    expect(storage.items.has(CHECKPOINT_KEY)).toBe(false);
    clock.advance(1);
    const saved = loadCheckpoint(storage);
    expect(saved.status === 'restored' && saved.state.speed).toBe(10);
  });

  it('restores the game on a reload: same state, and the show goes on from there', () => {
    const storage = memoryStorage();
    const first = fakeClock();
    const before = startHost({ content: workshop, seed: 1, storage, clock: first });
    before.store.advance(0);
    // The host is in the lobby until the phases are built; put it in the running phase by hand.
    const running = { ...before.store.getState(), phase: 'running' as const };
    expect(saveCheckpoint(storage, running)).toBeNull();
    before.stop();

    const second = fakeClock();
    const after = startHost({ content: workshop, seed: 99, storage, clock: second });
    expect(after.began).toEqual({ kind: 'restored' });
    expect(after.store.getState()).toEqual(running);
    second.advance(1000);
    expect(after.store.getState().minute).toBe(180);
  });

  it('restores the game as it was after real play, not just at the start', () => {
    const storage = memoryStorage();
    const clock = fakeClock();
    const store = createStore(runningGame());
    const loop = createHostLoop({ store, clock });
    loop.start();
    clock.advance(3000);
    expect(saveCheckpoint(storage, store.getState())).toBeNull();
    const loaded = loadCheckpoint(storage);
    expect(loaded.status === 'restored' && loaded.state).toEqual(store.getState());
  });

  it('starts new when nothing is saved', () => {
    const host = startHost({
      content: workshop,
      seed: 3,
      storage: memoryStorage(),
      clock: fakeClock(),
    });
    expect(host.began).toEqual({ kind: 'new' });
    expect(host.store.getState()).toEqual(createGame(workshop, 3));
  });

  it.each([
    ['not JSON', '{nope'],
    ['an old shape', JSON.stringify({ version: 0, state: {} })],
    ['a state that is not a game', JSON.stringify({ version: 1, state: { minute: 3 } })],
  ])('discards a save that is %s, starts new and says so', (_name, raw) => {
    const storage = memoryStorage();
    storage.items.set(CHECKPOINT_KEY, raw);
    const host = startHost({ content: workshop, seed: 3, storage, clock: fakeClock() });
    expect(host.began.kind).toBe('discarded');
    expect(host.store.getState()).toEqual(createGame(workshop, 3));
  });

  it('discards a save from an older build that lacks a tuning number, starts new and says so', () => {
    const storage = memoryStorage();
    const old = createGame(workshop, 3);
    const oldTuning = Object.fromEntries(
      Object.entries(workshop.tuning).filter(([key]) => key !== 'justSavedReadinessPercent'),
    );
    expect(
      saveCheckpoint(storage, { ...old, content: { ...workshop, tuning: oldTuning } }),
    ).toBeNull();
    const host = startHost({ content: workshop, seed: 3, storage, clock: fakeClock() });
    expect(host.began).toEqual({
      kind: 'discarded',
      reason: 'It was made by an older version of the game.',
    });
    expect(host.store.getState()).toEqual(createGame(workshop, 3));
  });

  it('starts a new show, not the old finale, when the saved show had ended', () => {
    const storage = memoryStorage();
    expect(saveCheckpoint(storage, { ...createGame(workshop, 3), phase: 'finale' })).toBeNull();
    const host = startHost({ content: workshop, seed: 3, storage, clock: fakeClock() });
    expect(host.began).toEqual({ kind: 'new' });
    expect(host.store.getState()).toEqual(createGame(workshop, 3));
  });

  it('says when it cannot save, and recovers when it can', () => {
    const clock = fakeClock();
    const storage = memoryStorage();
    let full = true;
    const failing = {
      ...storage,
      setItem(key: string, value: string) {
        if (full) throw new Error('Quota exceeded');
        storage.setItem(key, value);
      },
    };
    const host = startHost({ content: workshop, seed: 1, storage: failing, clock });
    let heard = 0;
    host.checkpoint.onError(() => heard++);
    host.store.dispatch({ type: 'setSpeed', speed: 10 });
    clock.advance(1000);
    expect(host.checkpoint.error()).toBe('Quota exceeded');
    full = false;
    clock.advance(1000);
    expect(host.checkpoint.error()).toBeNull();
    expect(heard).toBe(2);
    expect(storage.items.has(CHECKPOINT_KEY)).toBe(true);
  });
});
