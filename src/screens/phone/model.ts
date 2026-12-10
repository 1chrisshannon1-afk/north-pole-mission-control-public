import {
  tapSecondsLeft,
  type ClosedRound,
  type Content,
  type OpenRound,
  type Outcome,
  type PublicSnapshot,
} from '../../contracts';
import type { Capabilities, Unlocked } from '../../feedback';

/** What the phone needs of the workshop. The route hands it in, so this module never imports content. */
export type PhoneContent = Pick<
  Content,
  'toys' | 'cities' | 'stations' | 'disasters' | 'elfNames' | 'tuning'
>;

type Wish = PublicSnapshot['wishes'][number];

/** How long the phone waits for the snapshot to show a wish it just sent, before it says the host did not accept it. */
export const PENDING_MS = 6000;

const wrap = (pick: number, length: number): number =>
  ((Math.trunc(pick) % length) + length) % length;

/** A new elf name: one word from each list. `random` returns a number from 0 up to, not including, 1. */
export function rollElfName(content: PhoneContent, random: () => number): string {
  const { first, second } = content.elfNames;
  const a = first[wrap(random() * first.length, first.length)];
  const b = second[wrap(random() * second.length, second.length)];
  if (a === undefined || b === undefined) throw new Error('elf name list is empty');
  return `${a} ${b}`;
}

/** Wishes one phone may make. A workshop without the number is broken, and says so. */
export function wishLimit(content: PhoneContent): number {
  const limit = content.tuning['wishesPerPhone'];
  if (limit === undefined) throw new Error('the content has no wishesPerPhone tuning number');
  return limit;
}

/** This phone's wishes in the snapshot, in the order the host lists them. */
export function myWishes(snapshot: PublicSnapshot | null, uid: string): Wish[] {
  return snapshot === null ? [] : snapshot.wishes.filter((wish) => wish.playerId === uid);
}

/** A wish this phone sent that the snapshot may not show yet: how many it will show, and since when. */
export interface Pending {
  expected: number;
  at: number;
}

/** Wishes this phone has left: what the host accepted, as the snapshot shows it, and nothing it has not. */
export function wishesLeft(input: { limit: number; inSnapshot: number }): number {
  return Math.max(0, input.limit - input.inSnapshot);
}

/**
 * Where the last wish this phone sent stands. Right after a send the snapshot lags by up to a second,
 * so the phone holds Make a wish (`waiting`) and counts nothing. If the snapshot has not shown the wish
 * after `PENDING_MS`, the host did not accept it (`refused`), and the phone says so. Once the snapshot
 * shows it, or with no send, there is nothing to say (`settled`).
 */
export function sendStatus(input: {
  pending: Pending | null;
  inSnapshot: number;
  now: number;
}): 'waiting' | 'refused' | 'settled' {
  const { pending, inSnapshot, now } = input;
  if (pending === null || inSnapshot >= pending.expected) return 'settled';
  return now - pending.at < PENDING_MS ? 'waiting' : 'refused';
}

export type TrackingTone = 'neutral' | 'info' | 'good';

export interface Tracking {
  id: string;
  emoji: string;
  /** The headline of the card: what the wish is, and where it is going. */
  title: string;
  /** The status line: where it is, or that it is wrapped or delivered. */
  line: string;
  stage: Wish['stage'];
  /** 0 to 100, whole numbers. */
  percent: number;
  tone: TrackingTone;
}

/**
 * The station a building wish is at. The snapshot carries the share of the route done, and the
 * engine sets it to the stations passed over the stations on the route, so the share names the next one.
 */
function stationName(content: PhoneContent, wish: Wish, route: readonly string[]): string | null {
  const index = Math.min(route.length - 1, Math.floor(wish.progress * route.length + 1e-9));
  const id = route[index];
  if (id === undefined) return null;
  return content.stations.find((station) => station.id === id)?.name ?? id;
}

/** One live tracking card, written the way the spec says: "Your drone is in the Paint Shop, 60% done". */
export function trackWish(content: PhoneContent, wish: Wish): Tracking {
  const toy = content.toys.find((t) => t.id === wish.toyId);
  const city = content.cities.find((c) => c.id === wish.cityId)?.name ?? wish.cityId;
  const name = toy?.name ?? wish.toyId;
  // One number for the label, the badge and the bar: never 100% while the wish is still building,
  // and always 100% once it is wrapped or delivered, whatever progress the snapshot last carried.
  const finished = wish.stage === 'wrapped' || wish.stage === 'delivered';
  const percent = finished ? 100 : Math.min(99, Math.round(wish.progress * 100));
  const base = { id: wish.id, emoji: toy?.emoji ?? '🎁', title: `${name} for ${city}`, percent };
  switch (wish.stage) {
    case 'delivered':
      return {
        ...base,
        stage: wish.stage,
        line: `Delivered to ${city}!`,
        tone: 'good',
      };
    case 'wrapped':
      return { ...base, stage: wish.stage, line: 'Wrapped! Waiting for the sleigh.', tone: 'good' };
    case 'building': {
      const station = toy === undefined ? null : stationName(content, wish, toy.route);
      const where = station === null ? 'being built' : `in the ${station}`;
      return {
        ...base,
        stage: wish.stage,
        line: `Your ${name} is ${where}, ${String(percent)}% done`,
        tone: 'info',
      };
    }
    case 'queued':
      return {
        ...base,
        stage: wish.stage,
        line: `Your ${name} is waiting for its turn`,
        tone: 'neutral',
      };
  }
}

/** The places the audience can wish to, in the order the content lists them. */
export function audiencePlaces(content: PhoneContent): Content['cities'] {
  return content.cities.filter((city) => city.audience === true);
}

/** How many face-down chaos cards the phone shows. A workshop without the number is broken, and says so. */
export function chaosChoices(content: PhoneContent): number {
  const choices = content.tuning['chaosCardChoices'];
  if (choices === undefined) throw new Error('the content has no chaosCardChoices tuning number');
  return choices;
}

/** The seconds the chaos takeover counts down, as on the stage's takeover. */
export const CHAOS_COUNT = 3;

/** How long the takeover stays up if the player does not tap it away. */
export const CHAOS_SHOW_MS = 10000;

/**
 * The name of the disaster this phone's card caused, once it has struck: the stage's last disaster
 * when it is not the one that stood when the card was played. Null until then, and for an id the
 * workshop does not know.
 */
export function causedDisaster(
  content: PhoneContent,
  before: string | null,
  last: string | null,
): string | null {
  if (last === null || last === before) return null;
  return content.disasters.find((card) => card.id === last)?.name ?? null;
}

/**
 * What this phone cannot do for its alerts, in words for the player. Nothing degrades silently:
 * before the tap that unlocks alerts it says they are off, and after it, what the browser refused.
 */
export function alertNotes(capabilities: Capabilities, unlocked: Unlocked | null): string[] {
  const notes: string[] = [];
  if (!capabilities.vibrate)
    notes.push('This phone cannot vibrate, so an alert flashes the screen.');
  if (unlocked === null) {
    notes.push('Sound and keeping the screen awake are off until you tap Turn on alerts.');
    return notes;
  }
  if (!unlocked.sound) notes.push('Sound is not available here, so alerts make no jingle.');
  if (!unlocked.wakeLock)
    notes.push('This phone may lock its screen. Keep it awake to get alerts.');
  return notes;
}

/** What the phone's finale card says: how the show ended, the final Readiness and the top chaos agents. */
export interface PhoneFinale {
  /** Whether Christmas was saved, just or fully. */
  saved: boolean;
  outcome: Outcome;
  headline: string;
  /** One line that says why, from what happened; empty when the host did not say. */
  why: string;
  /** Final Christmas Readiness, a whole percentage. */
  percent: number;
  /** The first few Top Chaos Agents, best first. */
  chaos: { playerId: string; elfName: string; chaos: number }[];
}

/** How many chaos agents the phone's card lists; the stage shows the whole board. */
export const PHONE_CHAOS_SHOWN = 3;

/** The headline for each way the show can end. */
const FINALE_HEADLINES: Record<Outcome, string> = {
  saved: '🎅 Christmas is saved!',
  justSaved: '🎄 Christmas is saved, just!',
  cancelled: '😢 Christmas is cancelled',
};

/**
 * The finale card, or null before the finale. The way the show ended is the host's (`snapshot.ending`);
 * a host that does not say gets the same tiers from the content's tuning numbers.
 */
export function phoneFinale(
  content: PhoneContent,
  snapshot: PublicSnapshot | null,
): PhoneFinale | null {
  if (snapshot?.phase !== 'finale') return null;
  let outcome: Outcome;
  if (snapshot.ending !== undefined) {
    outcome = snapshot.ending.outcome;
  } else {
    const needed = content.tuning['savedReadinessPercent'];
    if (needed === undefined)
      throw new Error('the content has no savedReadinessPercent tuning number');
    const just = content.tuning['justSavedReadinessPercent'];
    if (just === undefined)
      throw new Error('the content has no justSavedReadinessPercent tuning number');
    outcome =
      snapshot.readiness >= needed
        ? 'saved'
        : snapshot.readiness >= just
          ? 'justSaved'
          : 'cancelled';
  }
  return {
    saved: outcome !== 'cancelled',
    outcome,
    headline: FINALE_HEADLINES[outcome],
    why: snapshot.ending?.why ?? '',
    percent: Math.round(snapshot.readiness),
    chaos: snapshot.leaderboard.filter((entry) => entry.chaos > 0).slice(0, PHONE_CHAOS_SHOWN),
  };
}

/** The link to the source, only when it is an https address; anything else is not drawn as a link. */
export function sourceLink(sourceUrl: string | null | undefined): string | null {
  return typeof sourceUrl === 'string' && sourceUrl.startsWith('https://') ? sourceUrl : null;
}

/** What the HELP FIX IT screen shows for an open round. */
export interface HelpView {
  /** What broke. */
  broke: string;
  /** The fix's label, or a plain prompt when the workshop has no fix for the disaster. */
  fix: string;
  taps: number;
  tapTarget: number;
  /** 0 to 100, whole numbers. */
  percent: number;
  /** Whole seconds until the phase ends, never below 0. */
  secondsLeft: number;
  /** The button is live only while the room is tapping. */
  canTap: boolean;
  phase: OpenRound['phase'];
}

export function helpView(content: PhoneContent, round: OpenRound, now: number): HelpView {
  const card = content.disasters.find((d) => d.id === round.disaster);
  return {
    broke: card?.name ?? round.disaster,
    fix: card?.fix.label ?? 'Help fix it',
    taps: round.taps,
    tapTarget: round.tapTarget,
    percent: Math.min(100, Math.round((round.taps / round.tapTarget) * 100)),
    secondsLeft: tapSecondsLeft(round, now),
    canTap: round.phase === 'helping',
    phase: round.phase,
  };
}

/** How a round ended, for this phone: a headline, and what this phone helped with. */
export interface RoundEnd {
  headline: string;
  helped: string;
  /** How the card is dressed: good when the room fixed it, warn when the Head Elf did, bad when it was missed. */
  tone: 'good' | 'warn' | 'bad';
}

/**
 * The end-of-round card. The host's closed round says how it ended; when the snapshot does not carry it
 * (`closed` absent or another round's), the phone says only what it can tell from the last round it saw.
 */
export function roundEnd(
  last: OpenRound,
  closed: ClosedRound | null | undefined,
  myTaps: number,
): RoundEnd {
  const outcome = closed?.id === last.id ? closed.outcome : null;
  const headline =
    outcome === 'fixedByRoom' || (outcome === null && last.taps >= last.tapTarget)
      ? 'The room fixed it! 🎉'
      : outcome === 'fixedByHeadElf'
        ? 'The Head Elf fixed it.'
        : outcome === 'missed'
          ? 'Too slow. It stays broken.'
          : 'The round is over.';
  const tone: RoundEnd['tone'] = headline.startsWith('The room')
    ? 'good'
    : outcome === 'missed'
      ? 'bad'
      : 'warn';
  const helped =
    myTaps === 0
      ? 'You cheered from the sidelines. Next round, tap!'
      : `You helped with ${String(myTaps)} ${myTaps === 1 ? 'tap' : 'taps'}`;
  return { headline, helped, tone };
}

const SHOW_OVER = 'Show over';
const SLEIGH_FLYING = 'The sleigh is flying! Watch the big screen';
const NOT_STARTED = 'Opens when the show starts';

/** The line under the wish button when no wish can be made now, by the phase the show is in; null while the show runs. */
export function wishPhaseNote(snapshot: PublicSnapshot | null): string | null {
  switch (snapshot?.phase) {
    case 'running':
      return null;
    case 'finale':
      return SHOW_OVER;
    case 'christmasEve':
      return SLEIGH_FLYING;
    default:
      return NOT_STARTED;
  }
}

/** The chaos button: whether a card may be played now, and the line that says why not. */
export function chaosButton(input: {
  snapshot: PublicSnapshot | null;
  card: number | null;
  joined: boolean;
}): { open: boolean; note: string } {
  const { snapshot, card, joined } = input;
  if (snapshot?.phase === 'finale') return { open: false, note: SHOW_OVER };
  if (card !== null) return { open: false, note: 'Card played' };
  if (!joined) return { open: false, note: 'No stage yet' };
  if (snapshot?.phase === 'christmasEve') return { open: false, note: SLEIGH_FLYING };
  if (snapshot?.phase !== 'running') return { open: false, note: NOT_STARTED };
  if (snapshot.round !== null && snapshot.round !== undefined)
    return { open: false, note: 'A round is on: help fix it' };
  switch (snapshot.chaosSlot) {
    case 'roundOn':
      return { open: false, note: 'A round is on: help fix it' };
    case 'slotTaken':
      return { open: false, note: 'Slot taken. Wait for the next' };
    case 'calm':
      return { open: false, note: 'Calm time. A slot opens soon' };
    case 'noneLeft':
      return { open: false, note: 'No disasters left' };
    default:
      return { open: true, note: 'Slot open! Tap to play your card' };
  }
}
