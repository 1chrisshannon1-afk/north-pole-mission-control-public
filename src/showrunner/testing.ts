// Test support for the showrunner: a small workshop and a clock a test drives by hand. Not part of
// the module's interface.
import type { Content, GameState } from '../contracts';
import { createGame } from '../sim-core';
import type { Clock } from './clock';
import type { KeyValueStore } from './checkpoint';

export const workshop: Content = {
  toys: [
    {
      id: 'train',
      name: 'Train',
      emoji: 't',
      parts: { wood: 2, paint: 1, wrapping: 1 },
      route: ['woodshop', 'paintShop', 'wrapping', 'qualityCheck'],
    },
  ],
  stations: [
    { id: 'woodshop', name: 'Woodshop', baseRate: 6 },
    { id: 'paintShop', name: 'Paint Shop', baseRate: 5 },
    { id: 'wrapping', name: 'Wrapping', baseRate: 8 },
    { id: 'qualityCheck', name: 'Quality Check', baseRate: 8 },
  ],
  teams: [
    { id: 'jingle', name: 'Jingle', skill: 1, station: 'woodshop' },
    { id: 'holly', name: 'Holly', skill: 1, station: 'paintShop' },
    { id: 'ginger', name: 'Ginger', skill: 1.2, station: 'wrapping' },
    { id: 'snow', name: 'Snow', skill: 1.2, station: 'qualityCheck' },
  ],
  reindeer: [{ id: 'rudolph', name: 'Rudolph', strength: 1, guidesThroughFog: true }],
  cities: [{ id: 'oslo', name: 'Oslo', region: 'europe', latitude: 59.9, longitude: 10.7 }],
  disasters: [
    {
      id: 'blizzard',
      name: 'Blizzard',
      headline: 'Blizzard',
      line: 'Blizzard',
      effect: { kind: 'stationOffline', station: 'woodshop', days: 2 },
      fix: { label: 'Fix it', actions: [{ type: 'clearFog' }] },
    },
  ],
  elfNames: { first: ['Jingle'], second: ['Toes'] },
  tuning: {
    firstDay: 1,
    christmasEveDay: 24,
    secondsPerDay: 8,
    startStockPerPart: 500,
    stockLowThreshold: 50,
    startWishesPerToyAndRegion: 60,
    wishRushOrders: 0,
    wishRushWishes: 0,
    energyDrainPerDay: 0.04,
    reorderDelayDays: 2,
    reorderMaxQuantity: 500,
    cocoaBreakMinutes: 120,
    overtimeMinutes: 480,
    overtimeRateBoost: 1.5,
    overtimeDrainMultiplier: 2,
    savedReadinessPercent: 90,
    justSavedReadinessPercent: 70,
    grinchQuietSeconds: 20,
    wishesPerPhone: 3,
    chaosCardsPerPhone: 1,
    chaosCardChoices: 3,
    disasterCooldownSeconds: 8,
    disasterQueueLimit: 5,
    worldWishSeconds: 2,
    leaderboardSize: 10,
    flightSecondsPerCity: 1.5,
    roundTapTarget: 20,
    roundTapsPerPhone: 12,
    roundSeconds: 12,
    roundTooSlowSeconds: 6,
    roundCalmSeconds: 20,
    roundMaxDisasters: 5,
  },
};

/** A game that is already running. */
export function runningGame(seed = 1): GameState {
  return { ...createGame(workshop, seed), phase: 'running' };
}

export interface FakeClock extends Clock {
  /** Moves time forward, firing each interval at the moments it falls due. */
  advance(ms: number): void;
}

export function fakeClock(): FakeClock {
  let time = 0;
  const timers = new Map<number, { ms: number; due: number; fn: () => void }>();
  let nextId = 0;
  return {
    now: () => time,
    every(ms, fn) {
      const id = nextId++;
      timers.set(id, { ms, due: time + ms, fn });
      return () => {
        timers.delete(id);
      };
    },
    advance(ms) {
      const end = time + ms;
      for (;;) {
        const due = [...timers.values()].filter((t) => t.due <= end);
        const first = due.sort((a, b) => a.due - b.due)[0];
        if (first === undefined) break;
        time = first.due;
        first.due += first.ms;
        first.fn();
      }
      time = end;
    },
  };
}

/** `localStorage` in memory. */
export function memoryStorage(): KeyValueStore & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
    removeItem: (key) => {
      items.delete(key);
    },
  };
}
