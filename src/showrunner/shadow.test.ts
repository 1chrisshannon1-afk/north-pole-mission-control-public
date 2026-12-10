import { describe, expect, it } from 'vitest';
import type { DisasterCard, GameState } from '../contracts';
import { createGame } from '../sim-core';
import { saveCheckpoint } from './checkpoint';
import { drawDisaster } from './chaos';
import { startHost } from './host';
import { createShadow } from './shadow';
import { createStore } from './store';
import { fakeClock, memoryStorage, runningGame, workshop } from './testing';

const DAY = 24 * 60;

const IDS = ['blizzard', 'elfFlu', 'glitterShortage', 'blitzenMissing', 'toyCraze'] as const;
/** The test workshop with a deck of five cards. */
const deck = {
  ...workshop,
  disasters: IDS.map((id) => ({ ...(workshop.disasters[0] as DisasterCard), id, name: id })),
};

function shadowed(game: GameState = runningGame()) {
  const store = createStore(game);
  return { store, shadow: createShadow(store, game) };
}

describe('the shadow timeline', () => {
  it('is the real game, exactly, while nobody has acted', () => {
    const { store, shadow } = shadowed();
    store.advance(3 * DAY + 17);
    store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    store.advance(DAY);
    expect(shadow.getState()).toEqual(store.getState());
  });

  it('diverges after the first fix, and not before', () => {
    const { store, shadow } = shadowed();
    store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    store.advance(60);
    const offline = (state: GameState) =>
      state.stations.find((s) => s.id === 'woodshop')?.offlineUntilMinute ?? null;
    expect(offline(store.getState())).not.toBeNull();
    expect(shadow.getState()).toEqual(store.getState());

    store.dispatch({ type: 'repair', station: 'woodshop' });
    store.advance(60);
    expect(shadow.getState()).not.toEqual(store.getState());
    expect(offline(store.getState())).toBeNull();
    expect(offline(shadow.getState())).not.toBeNull();
    expect(shadow.getState().minute).toBe(store.getState().minute);
  });

  it('receives the real game’s wishes and disasters and none of its recovery actions', () => {
    const { store, shadow } = shadowed();
    store.dispatch({ type: 'addWish', playerId: 'p1', toyId: 'train', cityId: 'oslo' });
    store.advance(30);
    store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    store.dispatch({ type: 'reorder', part: 'wood', quantity: 100 });
    store.dispatch({ type: 'cocoaBreak', teamId: 'jingle' });
    store.advance(30);
    const kept = shadow.getState().log.map(({ minute, action }) => [minute, action.type]);
    expect(kept).toEqual([
      [0, 'addWish'],
      [30, 'playDisaster'],
    ]);
    expect(shadow.getState().pendingReorders).toEqual([]);
  });

  it('reads up to date when asked after a long stretch of play', () => {
    const { store, shadow } = shadowed();
    store.advance(DAY);
    store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    store.advance(5 * DAY);
    expect(shadow.getState().minute).toBe(6 * DAY);
  });

  it('starts again when the real game goes back', () => {
    const start = runningGame();
    const { store, shadow } = shadowed(start);
    store.advance(DAY);
    expect(shadow.getState().minute).toBe(DAY);
    const back = createStore(start);
    const again = createShadow(back, start);
    again.getState();
    expect(again.getState().minute).toBe(0);
  });

  it('follows a game restored from a checkpoint, from its seed', () => {
    const storage = memoryStorage();
    const first = startHost({
      content: runningGame().content,
      seed: 1,
      storage,
      clock: fakeClock(),
      phase: 'running',
    });
    first.store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    first.store.advance(60);
    first.store.dispatch({ type: 'repair', station: 'woodshop' });
    first.store.advance(DAY);
    saveCheckpoint(storage, first.store.getState());
    first.stop();

    const second = startHost({
      content: runningGame().content,
      seed: 1,
      storage,
      clock: fakeClock(),
    });
    expect(second.began.kind).toBe('restored');
    expect(second.shadow.getState().minute).toBe(second.store.getState().minute);
    expect(second.shadow.getState().log.map((entry) => entry.action.type)).toEqual([
      'playDisaster',
    ]);
    second.stop();
  });
});

describe('drawing a disaster card', () => {
  it('is the same card for the same game', () => {
    const game = runningGame();
    expect(drawDisaster(game)).toBe(drawDisaster(structuredClone(game)));
  });

  it('is a card of the deck, and varies with the game', () => {
    const game = { ...createGame(deck, 1), phase: 'running' as const };
    const ids = new Set<string>(deck.disasters.map((d) => d.id));
    const seen = new Set<string>();
    for (let minute = 0; minute < 400; minute += 7) {
      const card = drawDisaster({ ...game, minute });
      expect(card !== null && ids.has(card)).toBe(true);
      if (card !== null) seen.add(card);
    }
    expect(seen.size).toBeGreaterThan(3);
  });

  it('skips the disaster that just struck and those already waiting', () => {
    const game = {
      ...createGame(deck, 1),
      phase: 'running' as const,
      lastDisaster: 'blizzard' as const,
      disasterQueue: ['elfFlu' as const],
    };
    for (let minute = 0; minute < 200; minute++) {
      const card = drawDisaster({ ...game, minute });
      expect(card).not.toBe('blizzard');
      expect(card).not.toBe('elfFlu');
    }
  });

  it('draws again from the whole deck when every card is spoken for, and nothing from an empty one', () => {
    const one = runningGame();
    expect(drawDisaster({ ...one, lastDisaster: 'blizzard' })).toBe('blizzard');
    expect(drawDisaster({ ...one, content: { ...one.content, disasters: [] } })).toBeNull();
  });
});

describe('the shadow’s final Readiness', () => {
  it('is null until the real game has launched, then the share its own launch delivered', () => {
    const { store, shadow } = shadowed();
    store.advance(23 * DAY);
    expect(shadow.getState().phase).not.toBe('finale');
    expect(shadow.finalReadiness()).toBeNull();
    store.setPhase('christmasEve');
    store.dispatch({ type: 'launch' });
    const ended = shadow.getState();
    expect(ended.phase).toBe('finale');
    const final = shadow.finalReadiness();
    expect(final).not.toBeNull();
    expect(final).toBeGreaterThanOrEqual(0);
    expect(final).toBeLessThanOrEqual(100);
  });
});
