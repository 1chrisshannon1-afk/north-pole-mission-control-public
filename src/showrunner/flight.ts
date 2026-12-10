import type { Flight } from '../contracts';

/** How far along the route the sleigh is at `now`: whole legs flown, and the rest of the current leg. */
export interface FlightProgress {
  /** Cities the sleigh has reached, so the cities whose ping has sounded. */
  reached: number;
  /** Legs flown as a fraction, 0 to the route's length; `reached` plus how far through the next leg. */
  leg: number;
  done: boolean;
}

/**
 * Where the flight is at `now`. The host's snapshot for the phones and the stage's drawing both read
 * it, so a phone's "delivered" and the stage's ping come from one clock.
 */
export function flightProgress(flight: Flight, now: number): FlightProgress {
  const length = flight.route.length;
  const leg = Math.min(length, Math.max(0, (now - flight.startedAt) / flight.msPerCity));
  const reached = Math.min(length, Math.floor(leg));
  return { reached, leg, done: reached >= length };
}

/** When the sleigh reaches city `index` (from 0): the moment of its ping, on the host's clock. */
export function pingTime(flight: Flight, index: number): number {
  return flight.startedAt + (index + 1) * flight.msPerCity;
}
