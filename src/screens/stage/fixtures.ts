// A frozen game for Mission Control's design pass (issue #13): the same workshop on December 14 in
// three states. The tests read these, and the dev-only preview draws them, so the screenshots and the
// tests show the same game.
import type { GameState } from '../../contracts';
import { content } from '../../content';
import { createGame } from '../../sim-core';
import type { MissionControlScene } from './selectors';

export const FIXTURE_NAMES = ['normal', 'bottleneck', 'disaster'] as const;
export type FixtureName = (typeof FIXTURE_NAMES)[number];

const DAY = 24 * 60;
/** December 14, 10:00: ten days to launch. */
const NOW = 13 * DAY + 10 * 60;

const base = createGame(content, 1214);

const normal: GameState = {
  ...base,
  minute: NOW,
  phase: 'running',
  speed: 10,
  teams: base.teams.map((team) => {
    const energy: Record<string, number> = {
      jingle: 0.82,
      tinsel: 0.41,
      sprinkle: 0.67,
      mistletoe: 0.74,
      holly: 0.58,
      nutmeg: 0.9,
      gingerbread: 0.63,
      snowflake: 0.77,
    };
    return {
      ...team,
      energy: energy[team.id] ?? 1,
      onBreakUntilMinute: team.id === 'tinsel' ? NOW + 90 : null,
    };
  }),
  inventory: { wood: 410, plastic: 290, electronics: 180, fabric: 350, paint: 120, wrapping: 460 },
  worldDemand: base.worldDemand.map((d) => ({ ...d, count: Math.round(d.count * 0.35) })),
  worldWork: [
    { toyId: 'train', region: 'europe', step: 1, count: 40 },
    { toyId: 'drone', region: 'americas', step: 1, count: 55 },
    { toyId: 'bear', region: 'asia', step: 1, count: 70 },
    { toyId: 'doll', region: 'africa', step: 2, count: 35 },
    { toyId: 'console', region: 'oceania', step: 2, count: 25 },
  ],
  worldWrapped: [
    { toyId: 'bear', region: 'europe', count: 120 },
    { toyId: 'train', region: 'americas', count: 95 },
  ],
  audienceWishes: [
    {
      id: 'w1',
      playerId: 'p1',
      toyId: 'drone',
      cityId: 'denver',
      stage: 'building',
      station: 'paintShop',
      progress: 0.6,
    },
    {
      id: 'w2',
      playerId: 'p2',
      toyId: 'bear',
      cityId: 'london',
      stage: 'wrapped',
      station: null,
      progress: 1,
    },
    {
      id: 'w3',
      playerId: 'p3',
      toyId: 'train',
      cityId: 'tokyo',
      stage: 'building',
      station: 'woodshop',
      progress: 0.2,
    },
    {
      id: 'w4',
      playerId: 'p4',
      toyId: 'robot',
      cityId: 'saoPaulo',
      stage: 'queued',
      station: null,
      progress: 0,
    },
    {
      id: 'w5',
      playerId: 'p5',
      toyId: 'bike',
      cityId: 'nairobi',
      stage: 'building',
      station: 'wrapping',
      progress: 0.85,
    },
    {
      id: 'w6',
      playerId: 'p6',
      toyId: 'console',
      cityId: 'sydney',
      stage: 'queued',
      station: null,
      progress: 0,
    },
  ],
  built: 1840,
  wrapped: 1610,
  delivered: 0,
};

/** Electronics falls behind: a toy craze piles up drones while its teams are tired or on a break. */
const bottleneck: GameState = {
  ...normal,
  teams: normal.teams.map((team) => (team.id === 'sprinkle' ? { ...team, energy: 0.22 } : team)),
  inventory: { ...normal.inventory, electronics: 45 },
  worldDemand: normal.worldDemand.map((d) =>
    d.toyId === 'drone' ? { ...d, count: d.count + 20 } : d,
  ),
};

/** A blizzard has shut the Woodshop for two days, and a conveyor jam waits behind it. */
const disaster: GameState = {
  ...normal,
  stations: normal.stations.map((station) =>
    station.id === 'woodshop' ? { ...station, offlineUntilMinute: NOW + 2 * DAY } : station,
  ),
  lastDisaster: 'blizzard',
  disasterQueue: ['conveyorJam'],
};

export const missionControlFixtures: Record<FixtureName, MissionControlScene> = {
  normal: {
    state: normal,
    readiness: 0.93,
    ghost: 0.61,
    shortfalls: [],
    alerts: [
      { type: 'giftDelivered', wishId: 'w0', cityId: 'honolulu' },
      { type: 'toyBuilt', toyId: 'drone', station: 'electronics' },
      { type: 'wishWrapped', wishId: 'w2', playerId: 'p2' },
      { type: 'reorderArrived', part: 'wood', quantity: 200 },
    ],
  },
  bottleneck: {
    state: bottleneck,
    readiness: 0.71,
    ghost: 0.55,
    shortfalls: [
      { kind: 'station', station: 'electronics', wishes: 320 },
      { kind: 'part', part: 'electronics', wishes: 60 },
    ],
    alerts: [
      { type: 'stockLow', part: 'electronics', remaining: 45 },
      { type: 'toyBuilt', toyId: 'bear', station: 'dollsAndPlush' },
      { type: 'wishWrapped', wishId: 'w2', playerId: 'p2' },
    ],
  },
  disaster: {
    state: disaster,
    readiness: 0.48,
    ghost: 0.39,
    shortfalls: [],
    alerts: [
      { type: 'disasterStruck', disaster: 'blizzard' },
      { type: 'toyBuilt', toyId: 'robot', station: 'electronics' },
      { type: 'wishWrapped', wishId: 'w2', playerId: 'p2' },
    ],
  },
};
