// What Mission Control shows, read from a GameState. Pure selectors: the screen draws their results
// and computes nothing of its own.
import type {
  DisasterCard,
  DisasterEffect,
  GameEvent,
  GameState,
  PartId,
  Shortfall,
  StationId,
} from '../../contracts';
import { WORLD_PLAYER } from '../../showrunner';
import { planPlaybook, tuningValue } from '../../sim-core';
import type { Tone } from '../../ui-kit';

const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_HOUR = 60;

/** Everything Mission Control draws. The live game will supply it; a fixture does for now. */
export interface MissionControlScene {
  state: GameState;
  /** Christmas Readiness, 0 to 1, or null before there is a forecast. */
  readiness: number | null;
  /** Where Readiness ends if nobody acts (the shadow timeline), 0 to 1, or null. */
  ghost: number | null;
  /** What keeps wishes off the sleigh, largest first: the forecast's `shortfalls`. */
  shortfalls: Shortfall[];
  /** The latest events, newest first. */
  alerts: GameEvent[];
  /** How the show ended, once the sleigh has flown; absent before. */
  outcome?: Outcome | null;
}

/** The end of the show's story: the engine's `christmasOutcome` event. */
export type Outcome = Extract<GameEvent, { type: 'christmasOutcome' }>;

export interface Calendar {
  /** The day of December. */
  day: number;
  /** Whole days until Christmas Eve. */
  daysLeft: number;
  /** "10:00". */
  time: string;
}

export function calendar(state: GameState): Calendar {
  const first = tuningValue(state.content, 'firstDay');
  const eve = tuningValue(state.content, 'christmasEveDay');
  // The calendar holds at Christmas Eve, as `dayOf` does for the phones.
  const day = Math.min(first + Math.floor(state.minute / MINUTES_PER_DAY), eve);
  const ofDay = state.minute % MINUTES_PER_DAY;
  const hours = String(Math.floor(ofDay / MINUTES_PER_HOUR)).padStart(2, '0');
  const minutes = String(ofDay % MINUTES_PER_HOUR).padStart(2, '0');
  return { day, daysLeft: Math.max(0, eve - day), time: `${hours}:${minutes}` };
}

/**
 * The wishes the audience made. The show's own stream of world wishes runs through the engine as
 * wishes from the `world` player; they are the world's, and no screen lists them as the room's.
 */
export function audienceWishes(state: GameState): GameState['audienceWishes'] {
  return state.audienceWishes.filter((wish) => wish.playerId !== WORLD_PLAYER);
}

/** The world's wishes still on their way: the counted demand and the show's own stream of wishes. */
export function worldWishesWaiting(state: GameState): number {
  const counted = state.worldDemand.reduce((n, d) => n + d.count, 0);
  const streamed = state.audienceWishes.filter(
    (wish) => wish.playerId === WORLD_PLAYER && wish.stage !== 'delivered',
  ).length;
  return counted + streamed;
}

/** How the finale reads: the headline, how many wishes made it, and the tone. */
export function outcomeLine(outcome: Outcome): { headline: string; detail: string; tone: Tone } {
  const share = `${String(Math.round(outcome.readiness))}%`;
  const detail = `${outcome.delivered.toLocaleString('en-US')} of ${outcome.total.toLocaleString('en-US')} wishes delivered (${share})`;
  return outcome.outcome === 'saved'
    ? { headline: '🎅 Christmas is saved!', detail, tone: 'good' }
    : { headline: '😢 Christmas is cancelled', detail, tone: 'bad' };
}

/** How a reading between 0 and 1 reads at a glance: good from `good` up, bad below `warn`. */
export function toneOf(value: number | null, good: number, warn: number): Tone {
  if (value === null) return 'neutral';
  if (value >= good) return 'good';
  return value >= warn ? 'warn' : 'bad';
}

export const STATION_STATUSES = ['running', 'idle', 'slowed', 'bottleneck', 'offline'] as const;
export type StationStatus = (typeof STATION_STATUSES)[number];

export interface StationRow {
  id: StationId;
  name: string;
  teams: number;
  /** Toys waiting at the station. */
  backlog: number;
  /** Days its crew needs to clear the backlog at today's pace; null when nobody is working it. */
  daysOfWork: number | null;
  status: StationStatus;
  /** Wishes the forecast says are still waiting here on Christmas Eve; 0 when it is no bottleneck. */
  held: number;
}

/** Toys waiting at each station: unbuilt demand at its first stop, then work part-way along a route. */
function backlogs(state: GameState): Map<StationId, number> {
  const routes = new Map(state.content.toys.map((toy) => [toy.id, toy.route]));
  const counts = new Map<StationId, number>();
  const add = (station: StationId | undefined, n: number) => {
    if (station !== undefined) counts.set(station, (counts.get(station) ?? 0) + n);
  };
  for (const d of state.worldDemand) add(routes.get(d.toyId)?.[0], d.count);
  for (const w of state.worldWork) add(routes.get(w.toyId)?.[w.step], w.count);
  for (const wish of state.audienceWishes) {
    if (wish.stage === 'building' && wish.station !== null) add(wish.station, 1);
    if (wish.stage === 'queued') add(routes.get(wish.toyId)?.[0], 1);
  }
  return counts;
}

/** The wishes each station is holding back, from the forecast's shortfalls. */
function heldAtStations(shortfalls: readonly Shortfall[]): Map<StationId, number> {
  const held = new Map<StationId, number>();
  for (const s of shortfalls) {
    if (s.kind === 'station') held.set(s.station, (held.get(s.station) ?? 0) + s.wishes);
  }
  return held;
}

/**
 * The production floor, one row per station. A station is a bottleneck when the forecast lists it
 * among the shortfalls: wishes are still waiting there on Christmas Eve. A station that is shut stays
 * "offline", which says more.
 */
export function stationRows(state: GameState, shortfalls: readonly Shortfall[]): StationRow[] {
  const held = heldAtStations(shortfalls);
  const skill = new Map(state.content.teams.map((t) => [t.id, t.skill]));
  const overtimeBoost = tuningValue(state.content, 'overtimeRateBoost');
  const waiting = backlogs(state);
  const rows = state.content.stations.map((station) => {
    const live = state.stations.find((s) => s.id === station.id);
    const offline =
      live?.offlineUntilMinute !== null &&
      live?.offlineUntilMinute !== undefined &&
      live.offlineUntilMinute > state.minute;
    const assigned = state.teams.filter((t) => t.station === station.id);
    const crew = assigned
      .filter((t) => t.onBreakUntilMinute === null || t.onBreakUntilMinute <= state.minute)
      .reduce((sum, t) => {
        const boost = t.overtimeUntilMinute === null ? 1 : overtimeBoost;
        return sum + (skill.get(t.id) ?? 0) * t.energy * (1 - t.outShare) * boost;
      }, 0);
    const speed = live?.speedFactor ?? 1;
    const perDay = offline ? 0 : crew * station.baseRate * 24 * speed;
    const backlog = waiting.get(station.id) ?? 0;
    const daysOfWork = perDay > 0 ? backlog / perDay : backlog === 0 ? 0 : null;
    const stuck = held.get(station.id) ?? 0;
    const status: StationStatus = offline
      ? 'offline'
      : stuck > 0
        ? 'bottleneck'
        : speed < 1
          ? 'slowed'
          : crew === 0
            ? 'idle'
            : 'running';
    return {
      id: station.id,
      name: station.name,
      teams: assigned.length,
      backlog,
      daysOfWork,
      status,
      held: status === 'bottleneck' ? stuck : 0,
    };
  });
  return rows;
}

export interface TeamRow {
  id: string;
  name: string;
  station: string;
  /** The station the team works at now. */
  stationId: StationId;
  energy: number;
  onBreak: boolean;
  /** Share of the team out sick, 0 to 1. */
  out: number;
  overtime: boolean;
}

export function teamRows(state: GameState): TeamRow[] {
  const stationName = new Map(state.content.stations.map((s) => [s.id, s.name]));
  return state.content.teams.map((team) => {
    const live = state.teams.find((t) => t.id === team.id);
    const until = (minute: number | null | undefined) =>
      minute !== null && minute !== undefined && minute > state.minute;
    return {
      id: team.id,
      name: team.name,
      station: stationName.get(live?.station ?? team.station) ?? team.station,
      stationId: live?.station ?? team.station,
      energy: live?.energy ?? 0,
      onBreak: until(live?.onBreakUntilMinute),
      out: live?.outShare ?? 0,
      overtime: until(live?.overtimeUntilMinute),
    };
  });
}

export interface StockRow {
  part: PartId;
  stock: number;
  /** The opening stock, the meter's top. */
  full: number;
  low: boolean;
  /** Wishes the forecast says this part's running out keeps from being built; 0 when none. */
  blocks: number;
}

export function stockRows(state: GameState, shortfalls: readonly Shortfall[]): StockRow[] {
  const full = tuningValue(state.content, 'startStockPerPart');
  const low = tuningValue(state.content, 'stockLowThreshold');
  return (Object.keys(state.inventory) as PartId[]).map((part) => {
    const stock = state.inventory[part] ?? 0;
    const blocks = shortfalls.reduce(
      (n, s) => (s.kind === 'part' && s.part === part ? n + s.wishes : n),
      0,
    );
    return { part, stock, full, low: stock <= low, blocks };
  });
}

export interface ReindeerRow {
  id: string;
  name: string;
  onDuty: boolean;
}

/** The herd by name, in the content's order. */
export function reindeerRows(state: GameState): ReindeerRow[] {
  return state.content.reindeer.map((r) => ({
    id: r.id,
    name: r.name,
    onDuty: state.reindeer.find((live) => live.id === r.id)?.status === 'onDuty',
  }));
}

export function reindeerCount(state: GameState): { onDuty: number; missing: string[] } {
  const names = new Map(state.content.reindeer.map((r) => [r.id, r.name]));
  return {
    onDuty: state.reindeer.filter((r) => r.status === 'onDuty').length,
    missing: state.reindeer
      .filter((r) => r.status === 'missing')
      .map((r) => names.get(r.id) ?? r.id),
  };
}

/** The disaster that last struck and how many wait behind it, or null when none has. */
export function disasterNow(state: GameState): { headline: string; queued: number } | null {
  if (state.lastDisaster === null) return null;
  const card = state.content.disasters.find((d) => d.id === state.lastDisaster);
  return { headline: card?.headline ?? state.lastDisaster, queued: state.disasterQueue.length };
}

/** One line of the alert feed for an event, with its tone. */
export function alertLine(state: GameState, event: GameEvent): { text: string; tone: Tone } {
  const { toys, stations, reindeer, cities, disasters } = state.content;
  const nameOf = (list: readonly { id: string; name: string }[], id: string) =>
    list.find((x) => x.id === id)?.name ?? id;
  switch (event.type) {
    case 'toyBuilt': {
      const toy = toys.find((t) => t.id === event.toyId);
      return {
        text: `${toy?.emoji ?? '🎁'} ${toy?.name ?? event.toyId} built in ${nameOf(stations, event.station)}`,
        tone: 'neutral',
      };
    }
    case 'wishWrapped':
      return { text: '🎀 A wish is wrapped and on the sleigh', tone: 'good' };
    case 'disasterStruck':
      return {
        text: `⚠ ${disasters.find((d) => d.id === event.disaster)?.headline ?? event.disaster}`,
        tone: 'bad',
      };
    case 'stockLow':
      return {
        text: `📦 ${event.part} running low: ${String(event.remaining)} left`,
        tone: 'warn',
      };
    case 'reorderArrived':
      return { text: `🚚 ${String(event.quantity)} ${event.part} arrived`, tone: 'info' };
    case 'reindeerFound':
      return { text: `🦌 ${nameOf(reindeer, event.reindeerId)} is back on duty`, tone: 'good' };
    case 'giftDelivered':
      return { text: `🎄 Delivered to ${nameOf(cities, event.cityId)}!`, tone: 'good' };
    case 'cityDelivered':
      return { text: `🛷 The sleigh reached ${nameOf(cities, event.cityId)}`, tone: 'info' };
    case 'christmasOutcome':
      return event.outcome === 'saved'
        ? { text: '🎅 Christmas is saved!', tone: 'good' }
        : { text: '😢 Christmas is cancelled', tone: 'bad' };
  }
}

/** What each part is called on the stage. */
export const PART_NAMES: Record<PartId, string> = {
  wood: 'Wood',
  plastic: 'Plastic',
  electronics: 'Electronics',
  fabric: 'Fabric',
  paint: 'Paint',
  wrapping: 'Wrapping paper',
};

/** A chip on the stage's bottom strip: one per station, then the parts, then the reindeer. */
export interface Chip {
  /** The station's id, or `parts` or `reindeer`. */
  id: StationId | 'parts' | 'reindeer';
  name: string;
  /** One or two words on how it is doing: "RUNNING", "BUSY", "Plastic LOW". */
  status: string;
  tone: Tone;
}

const STATION_WORDS: Record<StationStatus, { status: string; tone: Tone }> = {
  running: { status: 'RUNNING', tone: 'good' },
  idle: { status: 'NO TEAM', tone: 'warn' },
  slowed: { status: 'SLOWED', tone: 'warn' },
  // Busy is amber, never red: the audience reads "busy" at a glance, and red is kept for what broke.
  bottleneck: { status: 'BUSY', tone: 'warn' },
  offline: { status: 'SHUT DOWN', tone: 'bad' },
};

/** The part in the worst way, if any is: out first, then the one that blocks most, then the lowest. */
function worstPart(stock: readonly StockRow[]): StockRow | null {
  const short = stock.filter((s) => s.low || s.blocks > 0);
  const rank = (s: StockRow) => (s.stock <= 0 ? 2 : s.blocks > 0 ? 1 : 0);
  return (
    [...short].sort((a, b) => rank(b) - rank(a) || b.blocks - a.blocks || a.stock - b.stock)[0] ??
    null
  );
}

/** The stock a reorder is bringing for a part, as the strip says it: ' · +300 coming', or nothing. */
function onTheWay(state: GameState, part: PartId): string {
  const coming = state.pendingReorders
    .filter((r) => r.part === part)
    .reduce((n, r) => n + r.quantity, 0);
  return coming > 0 ? ` · +${String(coming)} coming` : '';
}

/** A part reads bad when it is gone or the forecast says it keeps wishes off the sleigh. */
const partTone = (s: StockRow): Tone => (s.stock <= 0 || s.blocks > 0 ? 'bad' : 'warn');

/** A chip is red only for what is gone: a part that ran out. A part that is merely low is amber. */
const partChipTone = (s: StockRow): Tone => (s.stock <= 0 ? 'bad' : 'warn');

/**
 * The bottom strip: every station, the parts and the reindeer, each in a word or two. The three-state
 * rule is the headline's: green or neutral when fine, amber for busy or low, red only for what the
 * disaster broke (a shut station, a part that is OUT, a reindeer MISSING). While the headline reads
 * ON TRACK nothing on the strip is red, so a green headline never sits over a red tile.
 */
export function stripChips(
  state: GameState,
  shortfalls: readonly Shortfall[],
  readiness: number | null,
): Chip[] {
  const calm = standingOf(state, readiness) === 'onTrack';
  const chips = chipsOf(state, shortfalls);
  return calm ? chips.map((c) => (c.tone === 'bad' ? { ...c, tone: 'warn' } : c)) : chips;
}

function chipsOf(state: GameState, shortfalls: readonly Shortfall[]): Chip[] {
  const stations: Chip[] = stationRows(state, shortfalls).map((row) => ({
    id: row.id,
    name: row.name,
    ...STATION_WORDS[row.status],
  }));
  const part = worstPart(stockRows(state, shortfalls));
  const herd = reindeerCount(state);
  const [firstMissing] = herd.missing;
  return [
    ...stations,
    part === null
      ? { id: 'parts', name: 'Parts', status: 'STOCKED', tone: 'good' }
      : {
          id: 'parts',
          name: 'Parts',
          status: `${PART_NAMES[part.part]} ${part.stock <= 0 ? 'OUT' : 'LOW'}${onTheWay(state, part.part)}`,
          tone: partChipTone(part),
        },
    firstMissing === undefined
      ? { id: 'reindeer', name: 'Reindeer', status: `ALL ${String(herd.onDuty)}`, tone: 'good' }
      : {
          id: 'reindeer',
          name: 'Reindeer',
          status:
            herd.missing.length === 1
              ? `${firstMissing} MISSING`
              : `${String(herd.missing.length)} MISSING`,
          tone: 'bad',
        },
  ];
}

/** The one sentence the stage tells the room, and the chip it is about. */
export interface Story {
  tone: Tone;
  /** The pill above the headline: "✅ ALL GOOD", "⚠ PROBLEM". */
  tag: string;
  /** The headline's first part, the problem in a few words: "Electronics can’t keep up." */
  lead: string;
  /** The headline's coloured end, what it means for Christmas: "Christmas is slipping." */
  emphasis: string;
  /** One line under the headline. */
  detail: string;
  /** The next problem down, in a few words, or null when there is only one. */
  also: string | null;
  /** The chip the headline is about, which grows on the strip; null when all is well. */
  focus: Chip['id'] | null;
}

interface Problem {
  tone: Tone;
  lead: string;
  detail: string;
  focus: Chip['id'];
}

/** Every problem on the floor, worst first: shut stations, missing reindeer, bottlenecks, parts, then the small ones. */
function problems(state: GameState, shortfalls: readonly Shortfall[]): Problem[] {
  const rows = stationRows(state, shortfalls);
  const found: Problem[] = [];
  for (const row of rows.filter((r) => r.status === 'offline')) {
    found.push({
      tone: 'bad',
      lead: `${row.name} is shut down.`,
      detail: 'Nothing gets built there until it opens again.',
      focus: row.id,
    });
  }
  // A disaster effect still in force is named before a general bottleneck: it is what the Head Elf fixes.
  const herd = reindeerCount(state);
  const [firstMissing] = herd.missing;
  if (firstMissing !== undefined) {
    found.push({
      tone: 'bad',
      lead:
        herd.missing.length === 1
          ? `${firstMissing} is still missing.`
          : `${String(herd.missing.length)} reindeer are still missing.`,
      detail: `Only ${String(herd.onDuty)} reindeer can pull the sleigh.`,
      focus: 'reindeer',
    });
  }
  for (const row of rows.filter((r) => r.status === 'bottleneck').sort((a, b) => b.held - a.held)) {
    found.push({
      tone: 'bad',
      lead: `${row.name} can’t keep up.`,
      detail: `${row.held.toLocaleString('en-US')} wishes will still be waiting there on Christmas Eve.`,
      focus: row.id,
    });
  }
  const part = worstPart(stockRows(state, shortfalls));
  if (part !== null) {
    const name = PART_NAMES[part.part];
    found.push({
      tone: partTone(part),
      lead: part.stock <= 0 ? `We’re out of ${name}.` : `${name} is running low.`,
      detail:
        part.blocks > 0
          ? `${part.blocks.toLocaleString('en-US')} wishes can’t be built without it.`
          : `Only ${part.stock.toLocaleString('en-US')} left. Time to reorder!`,
      focus: 'parts',
    });
  }
  // A small slowdown stays in the bottom strip; only a station with no team is worth a headline.
  for (const row of rows.filter((r) => r.status === 'idle')) {
    found.push({
      tone: 'warn',
      lead: `${row.name} has no team.`,
      detail: 'Nobody is building anything there.',
      focus: row.id,
    });
  }
  // Bad before warn, keeping the order above within each.
  return [...found.filter((p) => p.tone === 'bad'), ...found.filter((p) => p.tone !== 'bad')];
}

/** The one colour rule: ON TRACK, AT RISK or DISASTER. */
export type Standing = 'onTrack' | 'atRisk' | 'disaster';

/**
 * Green only when the forecast reaches the saving line and no round is open; red while a round is
 * open, or while a disaster went unfixed and the forecast is below the line; amber otherwise. The gauge, the headline and its badge all read it.
 */
export function standingOf(
  state: GameState,
  readiness: number | null,
  recoverable = true,
): Standing {
  if (state.round !== null) return 'disaster';
  const saved = tuningValue(state.content, 'savedReadinessPercent') / 100;
  const safe = readiness !== null && readiness >= saved;
  // A missed disaster stays red until the forecast is back over the saving line (the Head Elf's
  // plan can win it back), so the badge never says DISASTER beside "still on track".
  // It is red only while the Head Elf has a way back: if truly nothing helps, the stage is not red.
  if (!safe && recoverable && state.roundHistory.some((r) => r.outcome === 'missed'))
    return 'disaster';
  return safe ? 'onTrack' : 'atRisk';
}

const STANDING_TONE: Record<Standing, Tone> = { onTrack: 'good', atRisk: 'warn', disaster: 'bad' };
const STANDING_TAG: Record<Standing, string> = {
  onTrack: '✅ ON TRACK',
  atRisk: '⚠ AT RISK',
  disaster: '🚨 DISASTER',
};

/** What the problem means for Christmas, by the forecast. */
function stakes(readiness: number | null, saved: number): string {
  if (readiness === null) return '';
  if (readiness >= saved) return 'Christmas is still on track.';
  return readiness >= 0.6 ? 'Christmas is slipping.' : 'Christmas is in danger!';
}

/** True while the disaster's own effect shows in the workshop: the station still shut or slow, the reindeer still gone, and so on. */
function effectInForce(state: GameState, effect: DisasterEffect): boolean {
  switch (effect.kind) {
    case 'stationOffline':
      return state.stations.some((s) => s.id === effect.station && s.offlineUntilMinute !== null);
    case 'stationSlowdown':
      return state.stations.some((s) => s.id === effect.station && s.speedFactor < 1);
    case 'teamOut':
      return state.teams.some((t) => t.outShare > 0);
    case 'reindeerMissing':
      return state.reindeer.some((r) => r.id === effect.reindeerId && r.status === 'missing');
    case 'fogThreat':
      return state.fogThreat;
    case 'energyLoss':
      // A team still as tired as the loss left it; a rest or a few quiet days clears it.
      return state.teams.some(
        (t) => t.onBreakUntilMinute === null && t.energy <= 1 - effect.amount + 1e-9,
      );
    // The wishes and the lost stock are not undone by one fix the stage can point at.
    case 'extraWishes':
    case 'stockLoss':
    case 'stockZero':
      return false;
  }
}

/**
 * The latest disaster the room missed whose effect is still in force, or null. The headline names
 * it, because the audience watched it happen; the generic station headline waits until none is.
 */
export function missedDisasterInForce(state: GameState): DisasterCard | null {
  if (state.round !== null) return null;
  const latest = [...state.roundHistory].reverse().find((r) => r.outcome === 'missed');
  const card = state.content.disasters.find((d) => d.id === latest?.disaster);
  return card !== undefined && effectInForce(state, card.effect) ? card : null;
}

/**
 * The stage's headline: the worst problem on the floor and what it means for Christmas, or that
 * all is well. Only the worst one is told; the next one down gets a line of its own. Its colour and
 * badge are the one rule in `standingOf`.
 */
export function storyOf(
  state: GameState,
  readiness: number | null,
  shortfalls: readonly Shortfall[],
  recoverable = true,
): Story {
  const standing = standingOf(state, readiness, recoverable);
  const tone = STANDING_TONE[standing];
  const tag = STANDING_TAG[standing];
  const saved = tuningValue(state.content, 'savedReadinessPercent') / 100;
  const [worst, next] = problems(state, shortfalls);
  if (standing === 'onTrack') {
    // Whatever is wrong on the floor is in the bottom strip; the headline says Christmas is fine.
    return {
      tone,
      tag,
      lead: 'Christmas is',
      emphasis: 'on track.',
      detail: 'Every station is keeping up. Keep the wishes coming!',
      also: null,
      focus: worst?.focus ?? null,
    };
  }
  const missed = missedDisasterInForce(state);
  if (missed !== null) {
    return {
      tone,
      tag,
      lead: `${missed.stillLine ?? `${missed.name} is not over`}.`,
      emphasis: stakes(readiness, saved),
      detail: 'Only the room can fix what comes next: watch for the next disaster.',
      also: null,
      focus: worst?.focus ?? null,
    };
  }
  if (worst !== undefined) {
    return {
      tone,
      tag,
      lead: worst.lead,
      emphasis: stakes(readiness, saved),
      detail: worst.detail,
      also: next?.lead ?? null,
      focus: worst.focus,
    };
  }
  const open =
    state.round === null
      ? null
      : state.content.disasters.find((d) => d.id === state.round?.disaster);
  return {
    tone,
    tag,
    lead: open?.name ?? 'Christmas is',
    emphasis: open === undefined ? 'falling behind.' : stakes(readiness, saved),
    detail:
      open?.line ??
      'Every station is busy, but there is more to build than time. Ask the Head Elf!',
    also: null,
    focus: null,
  };
}

/**
 * True when the Head Elf's playbook has a plan that raises the forecast, so a red stage always has a
 * way back. It plans only while the show is running; at any other time there is nothing to ask.
 */
export function hasWayBack(state: GameState): boolean {
  if (state.phase !== 'running') return true;
  try {
    planPlaybook(state);
    return true;
  } catch {
    return false;
  }
}
