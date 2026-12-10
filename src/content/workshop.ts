import type { Reindeer, Station, Team, Toy } from '../contracts';

/**
 * Plastic is the heavy part (three or four in every toy that uses it) and the others are light: see
 * `startStockPerPart` in tuning.ts.
 */
export const toys: Toy[] = [
  {
    id: 'drone',
    name: 'Drone',
    emoji: '🛸',
    parts: { plastic: 4, electronics: 2, paint: 1, wrapping: 1 },
    route: ['electronics', 'paintShop', 'wrapping', 'qualityCheck'],
  },
  {
    id: 'bear',
    name: 'Teddy bear',
    emoji: '🧸',
    parts: { fabric: 3, wrapping: 1 },
    route: ['dollsAndPlush', 'wrapping', 'qualityCheck'],
  },
  {
    id: 'train',
    name: 'Train set',
    emoji: '🚂',
    parts: { wood: 2, plastic: 3, paint: 1, wrapping: 1 },
    route: ['woodshop', 'paintShop', 'wrapping', 'qualityCheck'],
  },
  {
    id: 'doll',
    name: 'Doll',
    emoji: '🪆',
    parts: { fabric: 2, plastic: 3, paint: 1, wrapping: 1 },
    route: ['dollsAndPlush', 'paintShop', 'wrapping', 'qualityCheck'],
  },
  {
    id: 'robot',
    name: 'Robot',
    emoji: '🤖',
    parts: { plastic: 4, electronics: 1, paint: 1, wrapping: 1 },
    route: ['electronics', 'paintShop', 'wrapping', 'qualityCheck'],
  },
  {
    id: 'blocks',
    name: 'Building blocks',
    emoji: '🧱',
    parts: { wood: 3, paint: 1, wrapping: 1 },
    route: ['woodshop', 'paintShop', 'wrapping', 'qualityCheck'],
  },
  {
    id: 'bike',
    name: 'Bicycle',
    emoji: '🚲',
    parts: { wood: 1, plastic: 4, paint: 1, wrapping: 1 },
    route: ['woodshop', 'paintShop', 'wrapping', 'qualityCheck'],
  },
  {
    id: 'console',
    name: 'Game console',
    emoji: '🎮',
    parts: { plastic: 4, electronics: 2, wrapping: 1 },
    route: ['electronics', 'wrapping', 'qualityCheck'],
  },
];

/**
 * Toys per hour for one team of skill 1 at full energy. The first four are only just enough for the
 * season's load (the season has about 20 days of energy-weighted work at the front, and a team tires
 * 4% a day), so losing a station, or a team, costs wishes; the last two have a little room, so a
 * surge of drones can be absorbed once a late shift has cleared the front of the line.
 */
export const stations: Station[] = [
  { id: 'woodshop', name: 'Woodshop', baseRate: 2.55 },
  { id: 'electronics', name: 'Electronics', baseRate: 1.68 },
  { id: 'dollsAndPlush', name: 'Dolls & Plush', baseRate: 1.85 },
  { id: 'paintShop', name: 'Paint Shop', baseRate: 3.5 },
  { id: 'wrapping', name: 'Wrapping', baseRate: 7.3 },
  { id: 'qualityCheck', name: 'Quality Check', baseRate: 8.7 },
];

export const teams: Team[] = [
  { id: 'jingle', name: 'Team Jingle', skill: 1.2, station: 'woodshop' },
  { id: 'tinsel', name: 'Team Tinsel', skill: 1, station: 'electronics' },
  { id: 'sprinkle', name: 'Team Sprinkle', skill: 0.9, station: 'electronics' },
  { id: 'mistletoe', name: 'Team Mistletoe', skill: 1.1, station: 'dollsAndPlush' },
  { id: 'holly', name: 'Team Holly', skill: 1, station: 'paintShop' },
  { id: 'nutmeg', name: 'Team Nutmeg', skill: 0.8, station: 'paintShop' },
  { id: 'gingerbread', name: 'Team Gingerbread', skill: 1.3, station: 'wrapping' },
  { id: 'snowflake', name: 'Team Snowflake', skill: 1.1, station: 'qualityCheck' },
];

export const reindeer: Reindeer[] = [
  { id: 'dasher', name: 'Dasher', strength: 1, guidesThroughFog: false },
  { id: 'dancer', name: 'Dancer', strength: 1, guidesThroughFog: false },
  { id: 'prancer', name: 'Prancer', strength: 1, guidesThroughFog: false },
  { id: 'vixen', name: 'Vixen', strength: 1, guidesThroughFog: false },
  { id: 'comet', name: 'Comet', strength: 1.2, guidesThroughFog: false },
  { id: 'cupid', name: 'Cupid', strength: 1, guidesThroughFog: false },
  { id: 'donner', name: 'Donner', strength: 1.2, guidesThroughFog: false },
  { id: 'blitzen', name: 'Blitzen', strength: 1.5, guidesThroughFog: false },
  { id: 'rudolph', name: 'Rudolph', strength: 1, guidesThroughFog: true },
];
