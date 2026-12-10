import {
  PART_IDS,
  type Forecast,
  type GameState,
  type PartId,
  type Plan,
  type RecoveryAction,
  type Shortfall,
  type StationId,
  type TeamState,
} from '../contracts';
import { apply, isRejected } from './apply';
import { tuningValue } from './create';
import { forecast } from './forecast';

const MINUTES_PER_DAY = 24 * 60;
/**
 * A forecast of a busy workshop takes about ten milliseconds and the planner has fifty, so it
 * forecasts at most twice: once to find the gaps, once more to see what is left after its first fixes.
 */
const ROUNDS = 2;
/** A forecast gain smaller than this is no gain. */
const GAIN_EPSILON = 1e-9;

/** One action the planner could take, the gap it closes, and how many wishes it is expected to win back. */
interface Candidate {
  action: RecoveryAction;
  /** The shortfall it works on, or null for a filler that works on none. */
  target: string | null;
  gain: number;
  reason: string;
}

type Step = Plan['steps'][number];

/**
 * The built-in recovery plan: a deterministic greedy search over recovery actions. It forecasts the
 * game, turns each shortfall into the actions that could close it, estimates how many of the
 * shortfall's wishes each would win back, and takes the largest gains first; after the first round it
 * forecasts what is left and goes again. Every step applies cleanly, in order, to the state given,
 * and is picked only for a positive estimated gain; a plan that would not raise the real forecast
 * is no plan. A plan has between `planMinActions`
 * and `planMaxActions` steps; where nothing falls short it rests the team that gains most, and where
 * nothing at all would raise the forecast it throws. It works only while the show is running.
 */
export function planPlaybook(state: GameState): Plan {
  if (state.phase !== 'running') {
    throw new RangeError(
      `The playbook plans only while the show is running, not in ${state.phase}.`,
    );
  }
  const most = tuningValue(state.content, 'planMaxActions');
  const least = tuningValue(state.content, 'planMinActions');

  const picked: Step[] = [];
  const targets: string[] = [];
  const opening = forecast(state);
  let current = state;
  let latest: Forecast = opening;
  for (let round = 0; round < ROUNDS && picked.length < most; round++) {
    if (round > 0) latest = forecast(current);
    if (latest.shortfalls.length === 0) break;
    const remaining = remainingByTarget(latest);
    const all = candidates(current, latest, remaining);
    // A part that runs out or a station that is down hides what is behind it, so the first round
    // takes those fixes alone when it has any, and leaves the rest for a forecast that can see.
    const room = most - picked.length;
    const structural = all.filter((c) => isStructural(current, c.action));
    let chosen = round === 0 ? choose(structural, remaining, room) : [];
    if (chosen.length === 0) chosen = choose(all, remaining, room);
    let added = 0;
    for (const candidate of chosen) {
      const result = apply(current, candidate.action);
      if (isRejected(result)) continue;
      current = result.state;
      picked.push({ action: candidate.action, reason: candidate.reason });
      if (candidate.target !== null && !targets.includes(candidate.target))
        targets.push(candidate.target);
      added += 1;
    }
    if (added === 0) break;
  }

  // Each action was picked for the wishes it wins back, and the plan as a whole must raise the
  // forecast. (A forecast of a busy workshop takes several milliseconds and the planner has fifty, so
  // one is spent on the whole plan; src/gameplay.test.ts checks that each action matters.)
  let steps = picked;
  let readiness = outcome(state, steps) ?? opening.readiness;
  if (readiness <= opening.readiness + GAIN_EPSILON) steps = [];
  if (steps.length > 0) {
    // A disaster effect still in force keeps its matched fix in the plan, even after a later disaster
    // was played and even where a bigger gap hides what the fix wins back from the forecast.
    for (const candidate of inForceFixes(state, opening)) {
      if (steps.length >= most) break;
      if (steps.some((s) => subject(s.action) === subject(candidate.action))) continue;
      const more = [...steps, { action: candidate.action, reason: candidate.reason }];
      const after = outcome(state, more);
      if (after === null || after < readiness - GAIN_EPSILON) continue;
      steps = more;
      readiness = after;
      if (candidate.target !== null && !targets.includes(candidate.target))
        targets.push(candidate.target);
    }
  }
  if (steps.length < least) {
    for (const candidate of fillers(state)) {
      if (steps.length >= least) break;
      const more = [...steps, { action: candidate.action, reason: candidate.reason }];
      const after = outcome(state, more);
      if (after === null || after <= readiness + GAIN_EPSILON) continue;
      steps = more;
      readiness = after;
    }
  }
  if (steps.length < least) {
    throw new RangeError(
      steps.length === 0
        ? 'Nothing the playbook could do would raise the forecast.'
        : `The playbook found only ${String(steps.length)} actions that raise the forecast.`,
    );
  }
  return {
    source: 'playbook',
    steps,
    narration: narrate(state, opening, steps.length > 0 ? targets : []),
  };
}

/**
 * The matched fix of every disaster effect still in force: a missing reindeer, a station down or
 * slow, a team short of elves, fog on the way. Each is picked for the cause it undoes, whether or not
 * the forecast can show the gain today.
 */
function inForceFixes(state: GameState, opening: Forecast): Candidate[] {
  const v = view(state, opening);
  const result: Candidate[] = [];
  for (const deer of state.reindeer) {
    if (deer.status !== 'missing') continue;
    result.push({
      action: { type: 'searchParty', reindeerId: deer.id },
      target: `reindeer:${deer.id}`,
      gain: 0,
      reason: `${v.name('reindeer', deer.id)} is still missing: send a search party.`,
    });
  }
  for (const st of state.stations) {
    if (st.offlineUntilMinute === null && st.speedFactor >= 1) continue;
    result.push({
      action: { type: 'repair', station: st.id },
      target: `station:${st.id}`,
      gain: 0,
      reason: `${v.name('station', st.id)} is still ${st.offlineUntilMinute === null ? 'slow' : 'down'}: repair it.`,
    });
  }
  if (state.fogThreat) {
    result.push({
      action: { type: 'clearFog' },
      target: null,
      gain: 0,
      reason: 'Fog is still threatening the flight: change the bulb.',
    });
  }
  for (const team of state.teams) {
    if (team.outShare <= 0) continue;
    result.push({
      action: { type: 'nurseTeam', teamId: team.id },
      target: `station:${team.station}`,
      gain: 0,
      reason: `${v.name('team', team.id)} is still short of elves: hot soup brings them back.`,
    });
  }
  return result;
}

/** The forecast Readiness after the steps are applied in order, or null if one does not apply. */
function outcome(state: GameState, steps: Step[]): number | null {
  let current = state;
  for (const { action } of steps) {
    const result = apply(current, action);
    if (isRejected(result)) return null;
    current = result.state;
  }
  return forecast(current).readiness;
}

/**
 * A fix that undoes a cause rather than working around it: parts, a search party, a repair, clearing
 * the fog, or bringing back the elves of a team out sick (a cocoa break does that too).
 */
function isStructural(state: GameState, action: RecoveryAction): boolean {
  switch (action.type) {
    case 'reorder':
    case 'searchParty':
    case 'repair':
    case 'nurseTeam':
    case 'clearFog':
      return true;
    case 'cocoaBreak':
      return (state.teams.find((t) => t.id === action.teamId)?.outShare ?? 0) > 0;
    default:
      return false;
  }
}

/** The wishes each shortfall keeps from the sleigh, by its label. */
function remainingByTarget(f: Forecast): Map<string, number> {
  return new Map(f.shortfalls.map((s) => [label(s), s.wishes]));
}

/**
 * The greedy pick: again and again, the candidate that wins back the most wishes from what is left of
 * its shortfall. A team, a station and a reindeer are acted on once per round.
 */
function choose(all: Candidate[], remaining: Map<string, number>, room: number): Candidate[] {
  const chosen: Candidate[] = [];
  const used = new Set<string>();
  while (chosen.length < room) {
    let best: Candidate | null = null;
    let bestGain = 0;
    for (const candidate of all) {
      if (used.has(subject(candidate.action))) continue;
      const left = candidate.target === null ? 0 : (remaining.get(candidate.target) ?? 0);
      const gain = Math.min(candidate.gain, left);
      if (gain > bestGain) {
        best = candidate;
        bestGain = gain;
      }
    }
    if (best === null) break;
    chosen.push(best);
    used.add(subject(best.action));
    if (best.target !== null)
      remaining.set(best.target, (remaining.get(best.target) ?? 0) - bestGain);
  }
  return chosen;
}

/** What an action acts on. Two reorders of one part are allowed: each brings its own delivery. */
function subject(action: RecoveryAction): string {
  switch (action.type) {
    case 'assignTeam':
    case 'cocoaBreak':
    case 'overtime':
    case 'nurseTeam':
      return `team:${action.teamId}`;
    case 'repair':
      return `station:${action.station}`;
    case 'searchParty':
      return `reindeer:${action.reindeerId}`;
    case 'prioritize':
      return 'priority';
    case 'clearFog':
      return 'fog';
    case 'reorder':
      return `reorder:${action.part}:${String(action.quantity)}`;
  }
}

function label(s: Shortfall): string {
  return s.kind === 'station'
    ? `station:${s.station}`
    : s.kind === 'part'
      ? `part:${s.part}`
      : `reindeer:${s.reindeerId}`;
}

/** The minute the clock waits at: the start of Christmas Eve. */
function christmasEveMinute(state: GameState): number {
  const days =
    tuningValue(state.content, 'christmasEveDay') - tuningValue(state.content, 'firstDay');
  return days * MINUTES_PER_DAY;
}

/** What the planner reads about the workshop, once per round. */
interface View {
  state: GameState;
  /** Simulated hours left until Christmas Eve. */
  hours: number;
  /** Energy a working team loses per simulated hour. */
  drain: number;
  shortfalls: Forecast['shortfalls'];
  name: (kind: 'station' | 'team' | 'reindeer', id: string) => string;
}

function view(state: GameState, f: Forecast): View {
  const { content } = state;
  const names = new Map<string, string>([
    ...content.stations.map((x) => [`station:${x.id}`, x.name] as const),
    ...content.teams.map((x) => [`team:${x.id}`, x.name] as const),
    ...content.reindeer.map((x) => [`reindeer:${x.id}`, x.name] as const),
  ]);
  return {
    state,
    hours: Math.max(0, christmasEveMinute(state) - state.minute) / 60,
    drain: tuningValue(content, 'energyDrainPerDay') / 24,
    shortfalls: f.shortfalls,
    name: (kind, id) => names.get(`${kind}:${id}`) ?? id,
  };
}

/**
 * The candidates for every shortfall, and for every gap hiding behind one. A wish waits for the first
 * part it lacks and at the first station that cannot keep up, so a second missing part, or a slow
 * station further down the line, only shows once the first is fixed. The planner finds those itself:
 * a part whose stock and orders fall short of what the unbuilt wishes use, and a station whose teams,
 * as they are, will not get through the wishes still to reach it. Each gap is sized by the larger of
 * the forecast's count and that estimate.
 */
function candidates(state: GameState, f: Forecast, remaining: Map<string, number>): Candidate[] {
  const v = view(state, f);
  const named = f.shortfalls.flatMap((s) => {
    switch (s.kind) {
      case 'part': {
        const wishes = Math.max(s.wishes, wishesShortOf(state, s.part));
        remaining.set(`part:${s.part}`, wishes);
        return partCandidates(v, s.part, wishes);
      }
      case 'reindeer':
        return [
          ...reindeerCandidates(v, s.reindeerId, s.wishes),
          ...fogCandidates(v, s.reindeerId, s.wishes),
        ];
      case 'station': {
        const wishes = Math.max(s.wishes, wishesBeyond(v, s.station));
        remaining.set(`station:${s.station}`, wishes);
        return stationCandidates(v, s.station, wishes);
      }
    }
  });
  const slow = state.stations.flatMap(({ id }) => {
    if (remaining.has(`station:${id}`)) return [];
    const wishes = wishesBeyond(v, id);
    if (wishes === 0) return [];
    remaining.set(`station:${id}`, wishes);
    return stationCandidates(v, id, wishes);
  });
  const hidden = PART_IDS.flatMap((part) => {
    if (remaining.has(`part:${part}`)) return [];
    const wishes = wishesShortOf(state, part);
    if (wishes === 0) return [];
    remaining.set(`part:${part}`, wishes);
    return partCandidates(v, part, wishes);
  });
  return [...named, ...slow, ...hidden];
}

/** Wishes still to pass through a station that its teams, as they are, will not get to in time. */
function wishesBeyond(v: View, station: StationId): number {
  return Math.max(0, Math.ceil(workThrough(v.state, station) - stationOutput(v, station)));
}

/** Wishes the stock and the parts on order of one part leave unbuilt, at its mean use per wish. */
function wishesShortOf(state: GameState, part: PartId): number {
  const need = partsStillNeeded(state, part);
  const gap = need - (state.inventory[part] ?? 0) - onOrder(state, part);
  if (gap <= 0 || need === 0) return 0;
  return Math.ceil((gap / need) * unbuiltWishes(state, part));
}

/** Unbuilt wishes whose toy uses the part. */
function unbuiltWishes(state: GameState, part: PartId): number {
  const toys = new Map(state.content.toys.map((toy) => [toy.id, toy]));
  const uses = (toyId: string) => (toys.get(toyId)?.parts[part] ?? 0) > 0;
  let total = 0;
  for (const entry of state.worldDemand) if (uses(entry.toyId)) total += entry.count;
  for (const wish of state.audienceWishes) {
    const toy = toys.get(wish.toyId);
    if (toy === undefined || !uses(wish.toyId)) continue;
    if (wish.stage === 'queued' || (wish.stage === 'building' && wish.station === toy.route[0]))
      total += 1;
  }
  return total;
}

/** A part runs out: reorder what the wishes still to be built need, if it can arrive in time. */
function partCandidates(v: View, part: PartId, wishes: number): Candidate[] {
  const { state } = v;
  const delayDays = tuningValue(state.content, 'reorderDelayDays');
  if (v.hours * 60 <= Math.round(delayDays * MINUTES_PER_DAY)) return [];
  const most = tuningValue(state.content, 'reorderMaxQuantity');
  const need = partsStillNeeded(state, part) - (state.inventory[part] ?? 0) - onOrder(state, part);
  if (need <= 0) return [];
  const result: Candidate[] = [];
  for (let left = need, i = 0; left > 0 && i < 2; left -= most, i++) {
    const quantity = Math.min(most, left);
    result.push({
      action: { type: 'reorder', part, quantity },
      target: `part:${part}`,
      gain: (wishes * quantity) / need,
      reason: `${capitalize(part)} runs out with ${String(wishes)} wishes unbuilt: ${String(quantity)} more arrive in ${String(delayDays)} days.`,
    });
  }
  return result;
}

/** Parts the unbuilt wishes will use: world demand, and the audience's wishes not past their first station. */
function partsStillNeeded(state: GameState, part: PartId): number {
  const toys = new Map(state.content.toys.map((toy) => [toy.id, toy]));
  let total = 0;
  for (const entry of state.worldDemand)
    total += entry.count * (toys.get(entry.toyId)?.parts[part] ?? 0);
  for (const wish of state.audienceWishes) {
    const toy = toys.get(wish.toyId);
    if (toy === undefined) continue;
    if (wish.stage === 'queued' || (wish.stage === 'building' && wish.station === toy.route[0]))
      total += toy.parts[part] ?? 0;
  }
  return total;
}

function onOrder(state: GameState, part: PartId): number {
  return state.pendingReorders
    .filter((r) => r.part === part)
    .reduce((sum, r) => sum + r.quantity, 0);
}

function reindeerCandidates(v: View, reindeerId: string, wishes: number): Candidate[] {
  const deer = v.state.reindeer.find((r) => r.id === reindeerId);
  if (deer?.status !== 'missing') return [];
  const name = v.name('reindeer', reindeerId);
  return [
    {
      action: { type: 'searchParty', reindeerId },
      target: `reindeer:${reindeerId}`,
      gain: wishes,
      reason: v.state.fogThreat
        ? `Fog is coming and only ${name} can guide the sleigh through it: find ${name}.`
        : `Without ${name} the sleigh leaves ${String(wishes)} wishes behind: send a search party.`,
    },
  ];
}

/** Fog threatens the flight and this reindeer is the one that guides through it: change its bulb. */
function fogCandidates(v: View, reindeerId: string, wishes: number): Candidate[] {
  const guide = v.state.content.reindeer.find((r) => r.id === reindeerId);
  if (!v.state.fogThreat || guide?.guidesThroughFog !== true) return [];
  const name = v.name('reindeer', reindeerId);
  return [
    {
      action: { type: 'clearFog' },
      target: `reindeer:${reindeerId}`,
      gain: wishes,
      reason: `${name}'s nose is flickering and the fog keeps ${String(wishes)} wishes off the sleigh: change the bulb.`,
    },
  ];
}

/** The mean energy of a team over the coming hours, as it tires from `energy` at `drain` an hour. */
function meanEnergy(energy: number, hours: number, drain: number): number {
  if (hours <= 0) return energy;
  const end = energy - drain * hours;
  if (end >= 0) return (energy + end) / 2;
  return (energy * (energy / drain)) / 2 / hours;
}

/** Toys a team makes at a station's rate over the coming hours, as it is now. */
function teamOutput(v: View, team: TeamState, rate: number, hours: number): number {
  const skill = v.state.content.teams.find((t) => t.id === team.id)?.skill ?? 0;
  const { minute } = v.state;
  if (team.onBreakUntilMinute !== null) {
    const after = Math.max(0, hours - (team.onBreakUntilMinute - minute) / 60);
    return skill * rate * meanEnergy(1, after, v.drain) * after;
  }
  return skill * rate * (1 - team.outShare) * meanEnergy(team.energy, hours, v.drain) * hours;
}

/** A station's toys per hour for one team of skill 1 at full energy, as it runs now. */
function stationRate(v: View, station: StationId, repaired = false): number {
  const base = v.state.content.stations.find((s) => s.id === station)?.baseRate ?? 0;
  const st = v.state.stations.find((s) => s.id === station);
  return base * (repaired || st === undefined ? 1 : st.speedFactor);
}

/** Hours of the coming ones the station is offline. */
function offlineHours(v: View, station: StationId): number {
  const st = v.state.stations.find((s) => s.id === station);
  if (st?.offlineUntilMinute == null) return 0;
  return Math.min(v.hours, (st.offlineUntilMinute - v.state.minute) / 60);
}

/** Toys the station makes in the hours left, as it is now (or once repaired). */
function stationOutput(v: View, station: StationId, repaired = false): number {
  const down = repaired ? 0 : offlineHours(v, station);
  const rate = stationRate(v, station, repaired);
  return v.state.teams
    .filter((t) => t.station === station)
    .reduce((sum, t) => sum + teamOutput(v, t, rate, v.hours) - teamOutput(v, t, rate, down), 0);
}

/** Wishes still to pass through a station: waiting there, or at an earlier step of their route. */
function workThrough(state: GameState, station: StationId): number {
  const toys = new Map(state.content.toys.map((toy) => [toy.id, toy]));
  const ahead = (toyId: string, from: number) => {
    const at = toys.get(toyId)?.route.indexOf(station) ?? -1;
    return at >= from;
  };
  let total = 0;
  for (const e of state.worldDemand) if (ahead(e.toyId, 0)) total += e.count;
  for (const e of state.worldWork) if (ahead(e.toyId, e.step)) total += e.count;
  for (const wish of state.audienceWishes) {
    if (wish.stage === 'wrapped' || wish.stage === 'delivered') continue;
    const route = toys.get(wish.toyId)?.route ?? [];
    const from = wish.station === null ? 0 : route.indexOf(wish.station);
    if (ahead(wish.toyId, from)) total += 1;
  }
  return total;
}

/** A station that cannot keep up: repair it, rest or push its teams, or lend it a team with time to spare. */
function stationCandidates(v: View, station: StationId, wishes: number): Candidate[] {
  const { state } = v;
  const st = state.stations.find((s) => s.id === station);
  if (st === undefined) return [];
  const where = v.name('station', station);
  const target = `station:${station}`;
  const result: Candidate[] = [];
  const short = `${String(wishes)} wishes would still be waiting at ${where} on Christmas Eve`;

  if (st.offlineUntilMinute !== null || st.speedFactor < 1) {
    result.push({
      action: { type: 'repair', station },
      target,
      gain: stationOutput(v, station, true) - stationOutput(v, station),
      reason:
        st.offlineUntilMinute !== null
          ? `${where} is down and ${short}: repair it.`
          : `${where} is running slow and ${short}: repair it.`,
    });
  }

  const rate = stationRate(v, station, true);
  const breakHours = tuningValue(state.content, 'cocoaBreakMinutes') / 60;
  const overtimeHours = tuningValue(state.content, 'overtimeMinutes') / 60;
  const boost = tuningValue(state.content, 'overtimeRateBoost');
  const extraDrain = tuningValue(state.content, 'overtimeDrainMultiplier') - 1;
  for (const team of state.teams.filter((t) => t.station === station)) {
    const who = v.name('team', team.id);
    if (team.outShare > 0) {
      const back =
        skillOf(v, team) *
        rate *
        team.outShare *
        meanEnergy(team.energy, v.hours, v.drain) *
        v.hours;
      if (back > 0) {
        result.push({
          action: { type: 'nurseTeam', teamId: team.id },
          target,
          gain: back,
          reason: `${who} is short of elves and ${short}: hot soup brings the sick elves back.`,
        });
      }
    }
    const rested = cocoaGain(v, team, rate, breakHours);
    if (rested > 0) {
      result.push({
        action: { type: 'cocoaBreak', teamId: team.id },
        target,
        gain: rested,
        reason:
          team.outShare > 0
            ? `${who} is short of elves and ${short}: a cocoa break brings everyone back.`
            : `${who} is flagging and ${short}: a cocoa break restores them.`,
      });
    }
    if (team.onBreakUntilMinute === null && team.overtimeUntilMinute === null) {
      const hours = Math.min(overtimeHours, v.hours);
      const now = teamOutput(v, team, rate, hours) / Math.max(hours, 1e-9);
      const extra = now * (boost - 1) * hours;
      // Overtime tires a team faster, which costs it work in every hour after.
      const tired = { ...team, energy: Math.max(0, team.energy - v.drain * extraDrain * hours) };
      const cost = teamOutput(v, team, rate, v.hours) - teamOutput(v, tired, rate, v.hours);
      if (extra - cost > 0) {
        result.push({
          action: { type: 'overtime', teamId: team.id },
          target,
          gain: extra - cost,
          reason: `${short}: overtime for ${who} closes part of the gap.`,
        });
      }
    }
  }

  // A team at a station with time to spare, which can keep up without it.
  for (const team of state.teams) {
    if (team.station === station) continue;
    if (v.shortfalls.some((s) => s.kind === 'station' && s.station === team.station)) continue;
    const from = team.station;
    const fromRate = stationRate(v, from);
    const spare =
      stationOutput(v, from) - teamOutput(v, team, fromRate, v.hours) - workThrough(state, from);
    if (spare < 0) continue;
    result.push({
      action: { type: 'assignTeam', teamId: team.id, station },
      target,
      gain:
        teamOutput(v, team, rate, v.hours) - teamOutput(v, team, rate, offlineHours(v, station)),
      reason: `${short}; ${v.name('station', from)} can spare ${v.name('team', team.id)}.`,
    });
  }
  return result;
}

function skillOf(v: View, team: TeamState): number {
  return v.state.content.teams.find((t) => t.id === team.id)?.skill ?? 0;
}

/** Toys a cocoa break wins: the team stops for the break, then works rested and at full strength. */
function cocoaGain(v: View, team: TeamState, rate: number, breakHours: number): number {
  if (team.onBreakUntilMinute !== null) return 0;
  if (team.energy >= 1 && team.outShare === 0) return 0;
  const after = Math.max(0, v.hours - breakHours);
  const skill = v.state.content.teams.find((t) => t.id === team.id)?.skill ?? 0;
  const rested = skill * rate * meanEnergy(1, after, v.drain) * after;
  return rested - teamOutput(v, team, rate, v.hours);
}

/** Actions that help even where nothing falls short: rest for the teams that would gain most from it. */
function fillers(state: GameState): Candidate[] {
  const v = view(state, { readiness: 100, shortfalls: [] });
  const breakHours = tuningValue(state.content, 'cocoaBreakMinutes') / 60;
  const rest = state.teams
    .map((team) => ({
      team,
      gain: cocoaGain(v, team, stationRate(v, team.station, true), breakHours),
    }))
    .filter((x) => x.gain > 0)
    .sort((a, b) => b.gain - a.gain)
    .map(({ team, gain }): Candidate => ({
      action: { type: 'cocoaBreak', teamId: team.id },
      target: null,
      gain,
      reason: `${v.name('team', team.id)} is tiring: a cocoa break keeps them going to Christmas Eve.`,
    }));
  const pushes = state.teams.map((team): Candidate => ({
    action: { type: 'overtime', teamId: team.id },
    target: null,
    gain: 0,
    reason: `Overtime for ${v.name('team', team.id)} builds a little ahead.`,
  }));
  return [...rest, ...pushes];
}

function narrate(state: GameState, opening: Forecast, targets: string[]): string {
  const v = view(state, opening);
  const readiness = `Readiness is heading for ${String(Math.round(opening.readiness))}%.`;
  if (targets.length === 0)
    return `${readiness} Nothing falls short, so the playbook rests the teams.`;
  const names = targets.map((t) => {
    const [kind, id = ''] = t.split(':');
    return kind === 'part' ? capitalize(id) : v.name(kind as 'station' | 'reindeer', id);
  });
  return `${readiness} The playbook goes after the largest gaps first: ${names.join(', ')}.`;
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}
