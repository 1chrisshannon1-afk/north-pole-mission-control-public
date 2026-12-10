// What the stage says about a disaster round, from the round state in the contracts. Pure.
import { tapSecondsLeft, type ClosedRound, type GameState, type HelperTaps } from '../../contracts';

const percent = (n: number) => `${String(Math.round(n * 100))}%`;

/**
 * The Head Elf's line as the room reads it: its first clause, one short sentence that fits one line at a
 * size readable from the back. `rest` is what follows (kept for screen readers, so no word is lost).
 */
export function shortLine(line: string): { shown: string; rest: string } {
  const match = /;|[.!?](?=\s|$)/.exec(line);
  if (match === null) return { shown: line, rest: '' };
  const cut = match[0] === ';' ? match.index : match.index + 1;
  const shown = line.slice(0, cut);
  return shown.trim() === '' ? { shown: line, rest: '' } : { shown, rest: line.slice(cut) };
}

/** How long the FIXED (or missed) moment stays up, in real milliseconds. */
export const MOMENT_MS = 5000;

/** The open round as the stage tells it. */
export interface RoundView {
  title: string;
  /** "Played by Tinsel Pip", or the Grinch when no phone played it. */
  by: string;
  /** "71% if nobody helps", or null when there is no forecast. It is the live forecast, which already
   * counts the disaster and nothing the room has not done yet: the readiness a missed round leaves. */
  cost: string | null;
  fix: string;
  taps: number;
  target: number;
  /** 0 to 1, for the meter. */
  fill: number;
  secondsLeft: number;
  tooSlow: boolean;
  /** The line under the meter. */
  prompt: string;
}

export function roundView(input: {
  state: GameState;
  readiness: number | null;
  nameOf: (id: string) => string;
  now: number;
}): RoundView | null {
  const { state, readiness, nameOf, now } = input;
  const round = state.round;
  if (round === null) return null;
  const card = state.content.disasters.find((d) => d.id === round.disaster);
  const tooSlow = round.phase === 'tooSlow';
  return {
    title: card?.name ?? round.disaster,
    by: round.playerId === undefined ? 'The Grinch' : nameOf(round.playerId),
    cost: readiness === null ? null : `${percent(readiness)} if nobody helps`,
    fix: card?.fix.label ?? 'Fix it',
    taps: round.taps,
    target: round.tapTarget,
    fill: Math.min(1, round.taps / round.tapTarget),
    secondsLeft: tapSecondsLeft(round, now),
    tooSlow,
    prompt: tooSlow
      ? 'The room was too slow. This one stays unfixed.'
      : 'Everybody tap HELP FIX IT on your phone!',
  };
}

/** The player who tapped most while the round was open, from the taps at its start and at its end. */
export function topHelperOf(
  before: HelperTaps,
  after: HelperTaps,
): { id: string; taps: number } | null {
  let best: { id: string; taps: number } | null = null;
  for (const [id, total] of Object.entries(after)) {
    const taps = total - (before[id] ?? 0);
    if (taps > 0 && (best === null || taps > best.taps)) best = { id, taps };
  }
  return best;
}

export interface Moment {
  outcome: ClosedRound['outcome'];
  headline: string;
  detail: string;
}

/** The short moment after a round closes: fixed by the room, fixed by the Head Elf, or missed. */
export function momentOf(input: {
  round: ClosedRound;
  state: GameState;
  helper: string | null;
}): Moment {
  const { round, state, helper } = input;
  const card = state.content.disasters.find((d) => d.id === round.disaster);
  const what = card?.fix.label ?? card?.name ?? round.disaster;
  switch (round.outcome) {
    case 'fixedByRoom':
      return {
        outcome: round.outcome,
        headline: '✅ FIXED by the room!',
        detail: helper === null ? what : `${what}. Top helper: ${helper}`,
      };
    case 'fixedByHeadElf':
      return {
        outcome: round.outcome,
        headline: '✅ FIXED by the Head Elf',
        detail: what,
      };
    case 'missed':
      return {
        outcome: round.outcome,
        headline: '❌ Missed it',
        detail: `${card?.name ?? round.disaster} stays broken.`,
      };
  }
}
