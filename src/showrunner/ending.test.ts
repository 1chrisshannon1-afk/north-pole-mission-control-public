import { describe, expect, it } from 'vitest';
import type { Command, DisasterCard, GameState } from '../contracts';
import { createHostLoop } from './loop';
import { createShadow } from './shadow';
import { createShow } from './show';
import { createStore } from './store';
import { fakeClock, runningGame, workshop } from './testing';

const KEY = 'remote-key';
/** A blizzard that keeps the woodshop, where every toy starts, closed for a month unless someone repairs it. */
const content = {
  ...workshop,
  disasters: [
    {
      ...(workshop.disasters[0] as DisasterCard),
      id: 'blizzard' as const,
      effect: { kind: 'stationOffline' as const, station: 'woodshop' as const, days: 30 },
    },
  ],
};

let counter = 0;
const remote = (type: Command['type'], payload: object = {}) =>
  ({ id: `e${String(counter++)}`, uid: 'presenter', ts: 0, key: KEY, type, payload }) as Command;

/** A show with one phone's wish, a blizzard, and a repair that the do-nothing game never makes. */
function playedShow() {
  const start: GameState = { ...runningGame(), content };
  const clock = fakeClock();
  const store = createStore(start);
  const shadow = createShadow(store, start);
  createHostLoop({ store, clock }).start();
  const show = createShow({ store, shadow, clock, remoteKey: KEY });
  show.join({ uid: 'player-0000000000000000000000', elfName: 'Jingle Toes' });
  store.dispatch({
    type: 'addWish',
    playerId: 'player-0000000000000000000000',
    toyId: 'train',
    cityId: 'oslo',
  });
  store.advance(60);
  store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
  store.advance(1);
  store.dispatch({ type: 'repair', station: 'woodshop' });
  return { clock, store, show };
}

/** The show launched and landed: the flight has played out on the clock. */
function finished() {
  const played = playedShow();
  const { show, store, clock } = played;
  show.handle(remote('jumpToChristmasEve'));
  show.handle(remote('launch'));
  clock.advance(60_000);
  expect(store.getState().phase).toBe('finale');
  expect(show.flying()).toBe(false);
  return played;
}

describe('the finale and the do-nothing ending', () => {
  it('has no ending before the finale, and the show’s own ending after the flight lands', () => {
    const { show, store, clock } = playedShow();
    expect(show.ending()).toBeNull();
    show.handle(remote('jumpToChristmasEve'));
    expect(show.ending()).toBeNull();
    show.handle(remote('launch'));
    expect(show.ending()).toBeNull();
    clock.advance(60_000);
    const ending = show.ending();
    expect(ending).toMatchObject({
      doNothing: false,
      readiness: show.snapshot().readiness,
      delivered: store.getState().delivered,
      wishes: 1,
      disasters: 1,
      elves: 1,
    });
    expect(show.ending()).toBe(ending);
  });

  it('plays the do-nothing ending from the shadow timeline, below what the show saved', () => {
    const { show } = finished();
    const real = show.ending();
    expect(show.handle(remote('showDoNothing'))).toEqual({ status: 'applied' });
    const ghost = show.ending();
    expect(ghost?.doNothing).toBe(true);
    expect(real?.outcome).toBe('saved');
    expect(ghost?.outcome).not.toBe('saved');
    expect(ghost?.readiness).toBeLessThan(real?.readiness ?? 0);
    expect(show.snapshot()).toMatchObject({ phase: 'finale', readiness: ghost?.readiness });
  });

  it('can be played only in the finale, and a second press or a rewind with nothing to undo does nothing', () => {
    const { show } = playedShow();
    expect(show.handle(remote('showDoNothing'))).toEqual({
      status: 'ignored',
      reason: 'notAllowedNow',
    });
    expect(show.handle(remote('rewind'))).toEqual({ status: 'ignored', reason: 'notAllowedNow' });
    const done = finished().show;
    expect(done.handle(remote('showDoNothing'))).toEqual({ status: 'applied' });
    expect(done.handle(remote('showDoNothing'))).toEqual({
      status: 'ignored',
      reason: 'notAllowedNow',
    });
  });

  it('does not play while the sleigh is still flying', () => {
    const { show } = playedShow();
    show.handle(remote('jumpToChristmasEve'));
    show.handle(remote('launch'));
    expect(show.flying()).toBe(true);
    expect(show.handle(remote('showDoNothing'))).toEqual({
      status: 'ignored',
      reason: 'notAllowedNow',
    });
  });

  it('rewinds to a deep-equal state, and to the same snapshot and ending', () => {
    const { show, store } = finished();
    const stateBefore = structuredClone(store.getState());
    const snapshotBefore = structuredClone(show.snapshot());
    const endingBefore = structuredClone(show.ending());

    show.handle(remote('showDoNothing'));
    expect(show.snapshot()).not.toEqual(snapshotBefore);
    expect(show.handle(remote('rewind'))).toEqual({ status: 'applied' });

    expect(store.getState()).toEqual(stateBefore);
    expect(show.snapshot()).toEqual(snapshotBefore);
    expect(show.ending()).toEqual(endingBefore);
    expect(show.ending()?.doNothing).toBe(false);
  });

  it('tells its subscribers when the do-nothing ending starts and when it is rewound', () => {
    const { show } = finished();
    let heard = 0;
    show.subscribe(() => {
      heard += 1;
    });
    show.handle(remote('showDoNothing'));
    show.handle(remote('rewind'));
    expect(heard).toBe(2);
  });
});
