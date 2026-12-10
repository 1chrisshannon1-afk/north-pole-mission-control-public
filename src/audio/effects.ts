import type { GameEvent } from '../contracts';

/** The stage's sound effects. */
export type Effect = 'bells' | 'alarm' | 'chime';

/** One tone of an effect, placed in seconds after the effect begins. */
export interface Tone {
  hertz: number;
  start: number;
  length: number;
  wave: OscillatorType;
  /** Loudness from 0 to 1. */
  gain: number;
}

const bellStrike = (hertz: number, start: number): Tone[] => [
  { hertz, start, length: 0.5, wave: 'sine', gain: 0.25 },
  // A bell's second tone sits at a bit under three times the first, which is what makes it ring.
  { hertz: hertz * 2.76, start, length: 0.25, wave: 'sine', gain: 0.1 },
];

/** Each effect as plain data, so a test reads what would sound without a speaker. */
export function effectTones(effect: Effect): Tone[] {
  switch (effect) {
    case 'bells':
      return [2093, 2637, 2349, 3136, 2637].flatMap((hertz, i) => bellStrike(hertz, i * 0.09));
    case 'alarm':
      return [0, 1, 2, 3].map((i) => ({
        hertz: i % 2 === 0 ? 880 : 660,
        start: i * 0.2,
        length: 0.18,
        wave: 'square',
        gain: 0.12,
      }));
    case 'chime':
      return [1047, 1319, 1568, 2093].map((hertz, i) => ({
        hertz,
        start: i * 0.14,
        length: i === 3 ? 0.9 : 0.4,
        wave: 'sine',
        gain: 0.3,
      }));
  }
}

/**
 * The sound an event makes, or null when it makes none. Every event that sounds also has its line in
 * the alert feed, so a muted room loses nothing it needs; the sound only adds to what the screen says.
 */
export function effectFor(event: GameEvent): Effect | null {
  switch (event.type) {
    case 'wishWrapped':
    case 'cityDelivered':
      return 'bells';
    case 'disasterStruck':
      return 'alarm';
    case 'reindeerFound':
    case 'reorderArrived':
      return 'chime';
    case 'christmasOutcome':
      return event.outcome === 'cancelled' ? 'alarm' : 'chime';
    case 'toyBuilt':
    case 'stockLow':
    case 'giftDelivered':
      return null;
  }
}
