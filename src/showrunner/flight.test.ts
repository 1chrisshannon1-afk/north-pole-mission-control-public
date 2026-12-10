import { describe, expect, it } from 'vitest';
import type { Command, Flight, GameState } from '../contracts';
import { flightProgress, pingTime } from './flight';
import { createHostLoop } from './loop';
import { createShadow } from './shadow';
import { createShow } from './show';
import { createStore } from './store';
import { fakeClock, runningGame, workshop } from './testing';

const KEY = 'remote-key';
const LEG = 1500;

// East to west: Tokyo, then Oslo, then Lima. Midnight reaches them in that order.
const content = {
  ...workshop,
  cities: [
    { id: 'oslo', name: 'Oslo', region: 'europe', latitude: 59.9, longitude: 10.7 },
    { id: 'lima', name: 'Lima', region: 'americas', latitude: -12, longitude: -77 },
    { id: 'tokyo', name: 'Tokyo', region: 'asia', latitude: 35.7, longitude: 139.7 },
  ],
};

const flight: Flight = { route: ['tokyo', 'oslo', 'lima'], startedAt: 1000, msPerCity: LEG };

describe('flightProgress', () => {
  it('has reached no city at the launch and every city at the end of the last leg', () => {
    expect(flightProgress(flight, 1000)).toEqual({ reached: 0, leg: 0, done: false });
    expect(flightProgress(flight, 1000 + 3 * LEG)).toEqual({ reached: 3, leg: 3, done: true });
    expect(flightProgress(flight, 1000 + 99 * LEG)).toEqual({ reached: 3, leg: 3, done: true });
  });

  it('counts a city as reached at its ping and not before', () => {
    expect(pingTime(flight, 0)).toBe(1000 + LEG);
    expect(flightProgress(flight, pingTime(flight, 1) - 1).reached).toBe(1);
    expect(flightProgress(flight, pingTime(flight, 1)).reached).toBe(2);
  });

  it('is part way through a leg between pings, and never before the start', () => {
    expect(flightProgress(flight, 1000 + LEG * 1.5).leg).toBe(1.5);
    expect(flightProgress(flight, 0)).toEqual({ reached: 0, leg: 0, done: false });
  });

  it('is done at once on a route with no city', () => {
    expect(flightProgress({ ...flight, route: [] }, 1000).done).toBe(true);
  });
});

function setup() {
  const start: GameState = { ...runningGame(), content };
  const clock = fakeClock();
  const store = createStore(start);
  const shadow = createShadow(store, start);
  createHostLoop({ store, clock }).start();
  const show = createShow({ store, shadow, clock, remoteKey: KEY });
  const uid = 'player-0000000000000000000000';
  show.join({ uid, elfName: 'Elf 000' });
  const remote = (type: 'jumpToChristmasEve' | 'launch'): Command => ({
    id: `c-${type}`,
    uid: 'presenter',
    ts: 0,
    type,
    key: KEY,
    payload: {},
  });
  for (const [n, cityId] of ['tokyo', 'oslo', 'lima'].entries()) {
    show.handle({
      id: `w${String(n)}`,
      uid,
      ts: 0,
      type: 'makeWish',
      payload: { toyId: 'train', cityId },
    });
  }
  show.handle(remote('jumpToChristmasEve'));
  return { clock, store, show, launch: () => show.handle(remote('launch')) };
}

const stageOf = (show: ReturnType<typeof setup>['show'], cityId: string) =>
  show.snapshot().wishes.find((wish) => wish.cityId === cityId)?.stage;

describe('the show during the flight', () => {
  it('has no flight before the launch, and tells the phones nothing early', () => {
    const { show } = setup();
    expect(show.flight()).toBeNull();
    expect(show.flying()).toBe(false);
    expect(show.snapshot().phase).toBe('christmasEve');
  });

  it('flies the route east to west from the moment of the launch', () => {
    const { clock, show, launch } = setup();
    clock.advance(5000);
    launch();
    expect(show.flight()).toEqual({
      route: ['tokyo', 'oslo', 'lima'],
      startedAt: 5000,
      msPerCity: LEG,
    });
    expect(show.flying()).toBe(true);
  });

  it('holds each gift back until the sleigh reaches its city, then shows it delivered at that ping', () => {
    const { clock, store, show, launch } = setup();
    launch();
    const carried = store.getState().audienceWishes.filter((wish) => wish.stage === 'delivered');
    expect(carried.length).toBeGreaterThan(0);
    // The engine has delivered them; the phones are not told yet, and the phase is not the finale.
    expect(['tokyo', 'oslo', 'lima'].map((id) => stageOf(show, id))).not.toContain('delivered');
    expect(show.snapshot().phase).toBe('christmasEve');

    clock.advance(LEG - 100);
    expect(stageOf(show, 'tokyo')).not.toBe('delivered');
    clock.advance(100);
    expect(stageOf(show, 'tokyo')).toBe('delivered');
    expect(stageOf(show, 'oslo')).not.toBe('delivered');
    expect(show.flying()).toBe(true);

    clock.advance(LEG);
    expect(stageOf(show, 'oslo')).toBe('delivered');
    expect(stageOf(show, 'lima')).not.toBe('delivered');
  });

  it('ends the flight at the last city: every gift delivered and the phase the finale', () => {
    const { clock, show, launch } = setup();
    launch();
    clock.advance(3 * LEG);
    expect(show.flying()).toBe(false);
    const snapshot = show.snapshot();
    expect(snapshot.phase).toBe('finale');
    expect(snapshot.wishes.every((wish) => wish.stage === 'delivered')).toBe(true);
  });

  it('tells a subscriber when the flight begins, at each ping within a tick of it, and at the end', () => {
    const { clock, show, launch } = setup();
    const heard: number[] = [];
    const stop = show.subscribe(() => heard.push(clock.now()));
    launch();
    clock.advance(3 * LEG);
    stop();
    expect(heard).toHaveLength(4);
    expect(heard[0]).toBe(0);
    for (const [i, at] of heard.slice(1).entries()) {
      const ping = LEG * (i + 1);
      expect(at).toBeGreaterThanOrEqual(ping);
      // A tick is 100 ms and the room's snapshot goes out within a second, so a phone hears inside two.
      expect(at - ping).toBeLessThanOrEqual(100);
    }
    clock.advance(10 * LEG);
    expect(heard).toHaveLength(4);
  });
});
