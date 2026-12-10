import type { DisasterCard } from '../contracts';
import { tuning } from './tuning';
import { teams } from './workshop';

export const disasters: DisasterCard[] = [
  {
    id: 'blizzard',
    name: 'Blizzard',
    headline: 'Blizzard on the Woodshop',
    line: 'The Woodshop is snowed in',
    explanation:
      'The Woodshop is snowed in, so no toy gets its wooden parts until it opens; digging it out first gets the line moving again.',
    stillLine: 'The Woodshop is still snowed in',
    effect: { kind: 'stationOffline', station: 'woodshop', days: tuning.blizzardOfflineDays },
    fix: { label: 'Dig out the Woodshop', actions: [{ type: 'repair', station: 'woodshop' }] },
  },
  {
    id: 'elfFlu',
    name: 'Elf flu',
    headline: 'Elf flu: half of a team is out',
    line: 'Half of a team is out sick',
    explanation:
      'Half a team is out sick and that slows every toy it builds; hot soup gets the sick elves back on their feet fastest.',
    stillLine: 'Half a team is still out sick',
    effect: { kind: 'teamOut', fraction: tuning.elfFluFraction },
    fix: {
      label: 'Hot soup for the sick elves',
      actions: teams.map((team) => ({ type: 'nurseTeam', teamId: team.id })),
    },
  },
  {
    id: 'glitterShortage',
    name: 'Glitter shortage',
    headline: 'Glitter shortage: the paint is running out',
    line: 'The paint is nearly gone',
    explanation:
      'Most of the paint is gone and painted toys start to stall; a rush order refills it before the line runs dry.',
    stillLine: 'The paint is still running out',
    effect: { kind: 'stockLoss', part: 'paint', fraction: tuning.glitterLossFraction },
    fix: {
      label: 'Rush-order paint',
      actions: [{ type: 'reorder', part: 'paint', quantity: tuning.glitterRushQuantity }],
    },
  },
  {
    id: 'blitzenMissing',
    name: 'Blitzen is missing',
    headline: 'Blitzen is missing from the stables',
    line: 'Blitzen is missing from the stables',
    explanation:
      'Without Blitzen the sleigh carries less on Christmas Eve; a search party is the only thing that brings him home.',
    stillLine: 'Blitzen is still missing',
    effect: { kind: 'reindeerMissing', reindeerId: 'blitzen' },
    fix: {
      label: 'Search party for Blitzen',
      actions: [{ type: 'searchParty', reindeerId: 'blitzen' }],
    },
  },
  {
    id: 'noseFlicker',
    name: "Rudolph's nose flickers",
    headline: "Rudolph's nose is flickering: fog ahead",
    line: "Rudolph's nose is flickering: fog ahead",
    explanation:
      'A flickering nose means Rudolph cannot lead through fog; a fresh bulb is the one thing that lights the way.',
    stillLine: "Rudolph's nose is still flickering",
    effect: { kind: 'fogThreat' },
    fix: { label: "Change Rudolph's bulb", actions: [{ type: 'clearFog' }] },
  },
  {
    id: 'toyCraze',
    name: 'Viral toy craze',
    headline: 'A drone goes viral: wishes pour in',
    line: 'Drone wishes pour in',
    explanation:
      'Wishes for drones just poured in, far more than the line planned for; drones first plus a late shift catches them up.',
    stillLine: 'The drone wishes are still piling up',
    effect: { kind: 'extraWishes', toyId: 'drone', count: tuning.toyCrazeWishes },
    fix: {
      label: 'Drones first, plus a late shift',
      // The late shift is the drone line's: the electronics and the paint teams the drones pass through.
      actions: [
        { type: 'prioritize', toyId: 'drone' },
        { type: 'overtime', teamId: 'tinsel' },
        { type: 'overtime', teamId: 'sprinkle' },
        { type: 'overtime', teamId: 'holly' },
        { type: 'overtime', teamId: 'nutmeg' },
      ],
    },
  },
  {
    id: 'conveyorJam',
    name: 'Conveyor jam',
    headline: 'Conveyor jam: wrapping slows to a crawl',
    line: 'Wrapping slows to a crawl',
    explanation:
      'The wrapping conveyor has slowed to a crawl and every toy waits behind it; unjamming it clears the queue.',
    stillLine: 'The wrapping conveyor is still jammed',
    effect: { kind: 'stationSlowdown', station: 'wrapping', factor: tuning.conveyorJamFactor },
    fix: { label: 'Unjam the conveyor', actions: [{ type: 'repair', station: 'wrapping' }] },
  },
  {
    id: 'ovenBreaks',
    name: 'Cookie oven breaks',
    headline: 'The cookie oven breaks: every team is flagging',
    line: 'Every team is flagging',
    explanation:
      'With the cookie oven broken every team is tired and slow; the backup oven gets everyone their energy back at once.',
    stillLine: 'The cookie oven is still broken',
    effect: { kind: 'energyLoss', amount: tuning.ovenEnergyLoss },
    fix: {
      label: 'Fire up the backup oven',
      actions: teams.map((team) => ({ type: 'cocoaBreak', teamId: team.id })),
    },
  },
];
