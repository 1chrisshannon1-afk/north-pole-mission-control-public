import type {
  AudienceWish,
  GameEvent,
  GameState,
  PartId,
  StationId,
  Toy,
  WorldDemand,
  WorldWork,
} from '../contracts';
import { tuningValue } from './create';
import { nextRandom } from './random';

const MINUTES_PER_DAY = 24 * 60;
/** Rates are fractions summed minute by minute; this absorbs their rounding error. */
const EPSILON = 1e-9;

export interface StepResult {
  state: GameState;
  events: GameEvent[];
}

interface ToyRule {
  toy: Toy;
  order: number;
  parts: [PartId, number][];
}

/** The world units and audience wishes waiting at one station. */
interface Queue {
  demand: WorldDemand[];
  /** Per entry of `demand`: its toy's rule. */
  demandRules: ToyRule[];
  /** The world units in `work`, and how many of them are the priority toy's. */
  workUnits: number;
  priorityWorkUnits: number;
  work: WorldWork[];
  waiting: number;
  /**
   * Whether the station has nothing it can work on, or null when that is not known. It is known
   * until a unit finishes, a unit or a part arrives, which is what clears it.
   */
  stalled: boolean | null;
}

/** What a step reads from the content, and its index of who waits where, built once per call. */
interface Context {
  toys: Map<string, ToyRule>;
  /** The toys' rules in content order, and each toy's place in it. */
  toyRules: ToyRule[];
  toyOrder: Map<string, number>;
  /** Per entry of `state.stations`: toys per minute for one team of skill 1 at full energy. */
  rate: number[];
  /** Per entry of `state.teams`. */
  skill: number[];
  /** Per entry of `state.stations`: the indices of its teams in `state.teams`. A team stays at its station during a step. */
  crews: number[][];
  queues: Map<StationId, Queue>;
  /** Per entry of `state.stations`: its queue, the same object `queues` holds. */
  stationQueues: Queue[];
  queued: number;
  /** Per toy, by its order in the content: whether the stock holds the parts to build one. */
  buildable: boolean[];
  /** The first minute at which something falls due (a reorder, the end of a break, overtime or an outage). */
  nextDue: number;
  drainPerMinute: number;
  stockLow: number;
  overtimeBoost: number;
  overtimeDrain: number;
}

/** One unit of work at a station: an audience wish, or one of a world count. */
type Unit =
  | { kind: 'audience'; wish: AudienceWish; step: number }
  | { kind: 'demand'; entry: WorldDemand; step: 0 }
  | { kind: 'work'; entry: WorldWork; step: number };

/**
 * Advances the game by whole simulated minutes. Wishes move along their toys' routes; each station
 * works at teams × skill × energy; a toy's parts are used when it leaves its first station, which is
 * when it counts as built; energy drains; reorders arrive. The input state is not changed, and how
 * the minutes are split into steps does not change the result.
 */
export function step(state: GameState, simMinutes: number): StepResult {
  if (!Number.isInteger(simMinutes) || simMinutes < 0) {
    throw new RangeError(`A step is a whole number of minutes, not ${String(simMinutes)}.`);
  }
  const s = copyState(state);
  const events: GameEvent[] = [];
  const ctx = buildContext(s);
  let remaining = simMinutes;
  while (remaining > 0) {
    if (s.minute >= ctx.nextDue || ctx.queued > 0) settle(s, ctx, events);
    const idle = idleMinutes(s, ctx, remaining);
    if (idle > 0) {
      restThrough(s, ctx, idle);
      remaining -= idle;
      continue;
    }
    work(s, ctx, events);
    s.minute += 1;
    remaining -= 1;
  }
  settle(s, ctx, events);
  s.worldWork = s.worldWork.filter((entry) => entry.count > 0);
  return { state: s, events };
}

/** Copies everything a step changes. Content, the log, reindeer and the disaster queue are shared. */
function copyState(state: GameState): GameState {
  const toyOrder = new Map(state.content.toys.map((toy, i) => [toy.id, i]));
  return {
    ...state,
    teams: state.teams.map((team) => ({ ...team })),
    stations: state.stations.map((station) => ({ ...station })),
    inventory: { ...state.inventory },
    pendingReorders: state.pendingReorders.map((reorder) => ({ ...reorder })),
    worldDemand: state.worldDemand.map((entry) => ({ ...entry })),
    worldWork: state.worldWork
      .map((entry) => ({ ...entry }))
      .sort((a, b) => compareWork(toyOrder, a, b)),
    worldWrapped: state.worldWrapped.map((entry) => ({ ...entry })),
    audienceWishes: state.audienceWishes.map((wish) => ({ ...wish })),
  };
}

/**
 * World work is kept in one canonical order, so the generator's picks do not depend on when an
 * emptied entry was cleared away.
 */
function compareWork(order: Map<string, number>, a: WorldWork, b: WorldWork): number {
  const byToy = (order.get(a.toyId) ?? 0) - (order.get(b.toyId) ?? 0);
  if (byToy !== 0) return byToy;
  if (a.region !== b.region) return a.region < b.region ? -1 : 1;
  return a.step - b.step;
}

function lookup<K, V>(map: Map<K, V>, key: K, what: string): V {
  const value = map.get(key);
  if (value === undefined) throw new Error(`The content has no ${what} "${String(key)}".`);
  return value;
}

function buildContext(s: GameState): Context {
  const { content } = s;
  const toys = new Map(
    content.toys.map((toy, order) => [
      toy.id,
      { toy, order, parts: Object.entries(toy.parts) as [PartId, number][] },
    ]),
  );
  const baseRates = new Map(content.stations.map((st) => [st.id, st.baseRate / 60]));
  const skills = new Map(content.teams.map((team) => [team.id, team.skill]));
  const ctx: Context = {
    toys,
    toyRules: [...toys.values()],
    toyOrder: new Map([...toys].map(([id, rule]) => [id, rule.order])),
    rate: s.stations.map((station) => lookup(baseRates, station.id, 'station')),
    skill: s.teams.map((team) => lookup(skills, team.id, 'team')),
    crews: s.stations.map((station) =>
      s.teams.flatMap((team, j) => (team.station === station.id ? [j] : [])),
    ),
    queues: new Map(),
    stationQueues: [],
    queued: 0,
    buildable: [],
    nextDue: -Infinity,
    drainPerMinute: tuningValue(content, 'energyDrainPerDay') / MINUTES_PER_DAY,
    stockLow: tuningValue(content, 'stockLowThreshold'),
    overtimeBoost: tuningValue(content, 'overtimeRateBoost'),
    overtimeDrain: tuningValue(content, 'overtimeDrainMultiplier'),
  };
  refreshBuildable(s, ctx);
  // An empty queue works like none, so every station has one from the start.
  ctx.stationQueues = s.stations.map((station) => queueAt(ctx, station.id));
  for (const entry of s.worldDemand) {
    const queue = queueAt(ctx, routeOf(ctx, entry.toyId)[0]);
    queue.demand.push(entry);
    queue.demandRules.push(lookup(ctx.toys, entry.toyId, 'toy'));
    queue.waiting += entry.count;
  }
  for (const entry of s.worldWork) {
    const queue = queueAt(ctx, routeOf(ctx, entry.toyId)[entry.step]);
    queue.work.push(entry);
    queue.waiting += entry.count;
    countWork(s, queue, entry.toyId, entry.count);
  }
  for (const wish of s.audienceWishes) {
    if (wish.stage === 'queued') ctx.queued += 1;
    if (wish.stage === 'building' && wish.station !== null) queueAt(ctx, wish.station).waiting += 1;
  }
  return ctx;
}

function routeOf(ctx: Context, toyId: string): StationId[] {
  return lookup(ctx.toys, toyId, 'toy').toy.route;
}

function queueAt(ctx: Context, station: StationId | undefined): Queue {
  if (station === undefined) throw new Error('A wish is past the end of its route.');
  let queue = ctx.queues.get(station);
  if (queue === undefined) {
    queue = {
      demand: [],
      demandRules: [],
      workUnits: 0,
      priorityWorkUnits: 0,
      work: [],
      waiting: 0,
      stalled: null,
    };
    ctx.queues.set(station, queue);
  }
  // Whoever asks for a queue may be about to add to it.
  queue.stalled = null;
  return queue;
}

/** Whatever falls due when the clock reaches the current minute. */
function settle(s: GameState, ctx: Context, events: GameEvent[]): void {
  const now = s.minute;

  if (s.pendingReorders.some((reorder) => reorder.arrivesAtMinute <= now)) {
    for (const { part, quantity, arrivesAtMinute } of s.pendingReorders) {
      if (arrivesAtMinute > now) continue;
      s.inventory[part] = (s.inventory[part] ?? 0) + quantity;
      events.push({ type: 'reorderArrived', part, quantity });
    }
    s.pendingReorders = s.pendingReorders.filter((reorder) => reorder.arrivesAtMinute > now);
    refreshBuildable(s, ctx);
    for (const queue of ctx.queues.values()) queue.stalled = null;
  }

  for (const team of s.teams) {
    if (team.onBreakUntilMinute !== null && team.onBreakUntilMinute <= now) {
      team.onBreakUntilMinute = null;
      team.energy = 1;
      team.outShare = 0;
    }
    if (team.overtimeUntilMinute !== null && team.overtimeUntilMinute <= now) {
      team.overtimeUntilMinute = null;
    }
  }
  for (const station of s.stations) {
    if (station.offlineUntilMinute !== null && station.offlineUntilMinute <= now) {
      station.offlineUntilMinute = null;
    }
  }

  if (ctx.queued > 0) {
    for (const wish of s.audienceWishes) {
      if (wish.stage !== 'queued') continue;
      const first = routeOf(ctx, wish.toyId)[0] ?? null;
      wish.stage = 'building';
      wish.station = first;
      wish.progress = 0;
      if (first !== null) queueAt(ctx, first).waiting += 1;
    }
    ctx.queued = 0;
  }

  // Nothing changes in a settle before this minute, so the step skips it until then.
  let due = Infinity;
  for (const reorder of s.pendingReorders) due = Math.min(due, reorder.arrivesAtMinute);
  for (const team of s.teams) {
    if (team.onBreakUntilMinute !== null) due = Math.min(due, team.onBreakUntilMinute);
    if (team.overtimeUntilMinute !== null) due = Math.min(due, team.overtimeUntilMinute);
  }
  for (const station of s.stations) {
    if (station.offlineUntilMinute !== null) due = Math.min(due, station.offlineUntilMinute);
  }
  ctx.nextDue = due;
}

/**
 * Works out which toys the stock can build, and says whether that changed. Stock changes only when
 * a toy is built or a reorder arrives, so the answer is kept until then.
 */
function refreshBuildable(s: GameState, ctx: Context, used = false): boolean {
  let changed = false;
  for (const rule of ctx.toyRules) {
    // Parts only being used, a toy that could not be built still cannot.
    if (used && ctx.buildable[rule.order] === false) continue;
    let ok = true;
    for (const [part, needed] of rule.parts) {
      if ((s.inventory[part] ?? 0) < needed) {
        ok = false;
        break;
      }
    }
    if (ctx.buildable[rule.order] !== ok) changed = true;
    ctx.buildable[rule.order] = ok;
  }
  return changed;
}

/**
 * How many of the coming minutes (at most `limit`) nothing can happen in: no station can work and
 * nothing falls due, so the clock may move straight through them.
 */
function idleMinutes(s: GameState, ctx: Context, limit: number): number {
  for (let i = 0; i < s.stations.length; i++) {
    const station = s.stations[i];
    if (station === undefined || station.offlineUntilMinute !== null) continue;
    const queue = ctx.stationQueues[i];
    if (queue !== undefined && queue.waiting > 0 && !isStalled(s, ctx, station.id, queue)) return 0;
  }
  let until = s.minute + limit;
  for (const reorder of s.pendingReorders) until = Math.min(until, reorder.arrivesAtMinute);
  for (const team of s.teams) {
    if (team.onBreakUntilMinute !== null) until = Math.min(until, team.onBreakUntilMinute);
    if (team.overtimeUntilMinute !== null) until = Math.min(until, team.overtimeUntilMinute);
  }
  for (const station of s.stations) {
    if (station.offlineUntilMinute !== null) until = Math.min(until, station.offlineUntilMinute);
  }
  return until - s.minute;
}

/** The minutes `idleMinutes` found: the teams tire minute by minute exactly as in `work`. */
function restThrough(s: GameState, ctx: Context, minutes: number): void {
  for (const station of s.stations) station.carry = 0;
  for (const team of s.teams) {
    if (team.onBreakUntilMinute !== null) continue;
    const drain = ctx.drainPerMinute * (team.overtimeUntilMinute === null ? 1 : ctx.overtimeDrain);
    // The same subtractions as `work`, one a minute, held in a local until the last; only the
    // final one can go below zero, which is where `work` stops at zero.
    let energy = team.energy;
    for (let i = 0; i < minutes && energy > 0; i++) energy -= drain;
    team.energy = Math.max(0, energy);
  }
  s.minute += minutes;
}

/** One minute of work at every station, then the working teams tire (faster on overtime). */
function work(s: GameState, ctx: Context, events: GameEvent[]): void {
  for (let i = 0; i < s.stations.length; i++) {
    const station = s.stations[i];
    if (station === undefined) continue;
    const queue = ctx.stationQueues[i];
    if (
      station.offlineUntilMinute !== null ||
      queue === undefined ||
      queue.waiting === 0 ||
      isStalled(s, ctx, station.id, queue)
    ) {
      station.carry = 0;
      continue;
    }
    let crew = 0;
    for (const j of ctx.crews[i] ?? []) {
      const team = s.teams[j];
      if (team === undefined || team.onBreakUntilMinute !== null) continue;
      const boost = team.overtimeUntilMinute === null ? 1 : ctx.overtimeBoost;
      crew += (ctx.skill[j] ?? 0) * team.energy * (1 - team.outShare) * boost;
    }
    station.carry += crew * (ctx.rate[i] ?? 0) * station.speedFactor;
    while (station.carry >= 1 - EPSILON) {
      const unit = nextUnit(s, ctx, station.id, queue);
      if (unit === null) {
        // A station with nothing it can work on banks nothing.
        station.carry = 0;
        break;
      }
      finish(s, ctx, events, station.id, unit);
      station.carry = Math.max(0, station.carry - 1);
    }
  }

  for (const team of s.teams) {
    if (team.onBreakUntilMinute === null) {
      const drain = team.overtimeUntilMinute === null ? 1 : ctx.overtimeDrain;
      team.energy = Math.max(0, team.energy - ctx.drainPerMinute * drain);
    }
  }
}

function hasParts(ctx: Context, rule: ToyRule): boolean {
  return ctx.buildable[rule.order] === true;
}

/** The unbuilt world demand of one toy and region that has the parts to be built. */
function demandWeight(ctx: Context, entry: WorldDemand, rule: ToyRule | undefined): number {
  return entry.count > 0 && rule !== undefined && hasParts(ctx, rule) ? entry.count : 0;
}

/** The first audience wish the station can work on, if any. */
function firstAudience(s: GameState, ctx: Context, station: StationId): Unit | null {
  for (const wish of s.audienceWishes) {
    if (wish.stage !== 'building' || wish.station !== station) continue;
    const rule = lookup(ctx.toys, wish.toyId, 'toy');
    const at = rule.toy.route.indexOf(station);
    if (at === 0 && !hasParts(ctx, rule)) continue;
    return { kind: 'audience', wish, step: at };
  }
  return null;
}

/**
 * Whether the station has nothing it can work on. A station in that state banks no work, so a
 * minute at it changes nothing, however the minutes are split into steps.
 */
function isStalled(s: GameState, ctx: Context, station: StationId, queue: Queue): boolean {
  if (queue.stalled === null) {
    queue.stalled =
      firstAudience(s, ctx, station) === null &&
      queue.workUnits === 0 &&
      !queue.demand.some((entry, i) => demandWeight(ctx, entry, queue.demandRules[i]) > 0);
  }
  return queue.stalled;
}

/**
 * The next unit the station works on. Audience wishes are fast-tracked: they go first, in the order
 * they were made. Then the priority toy, then everything else. Among world units the seeded
 * generator picks one, weighted by how many are waiting.
 */
function nextUnit(s: GameState, ctx: Context, station: StationId, queue: Queue): Unit | null {
  const audience = firstAudience(s, ctx, station);
  if (audience !== null) return audience;

  // How many world units the station can work on now: the priority toy's, and all the others'.
  const { priorityToyId } = s;
  const { demand, demandRules, work } = queue;
  let priority = 0;
  let rest = 0;
  for (let i = 0; i < demand.length; i++) {
    const entry = demand[i];
    if (entry === undefined) continue;
    const weight = demandWeight(ctx, entry, demandRules[i]);
    if (entry.toyId === priorityToyId) priority += weight;
    else rest += weight;
  }
  priority += queue.priorityWorkUnits;
  rest += queue.workUnits - queue.priorityWorkUnits;
  const usePriority = priority > 0;
  const total = usePriority ? priority : rest;
  if (total === 0) return null;

  const draw = nextRandom(s.rng);
  s.rng = draw.rng;
  let target = Math.floor(draw.value * total);
  for (let i = 0; i < demand.length; i++) {
    const entry = demand[i];
    if (entry === undefined || (entry.toyId === priorityToyId) !== usePriority) continue;
    target -= demandWeight(ctx, entry, demandRules[i]);
    if (target < 0) return { kind: 'demand', entry, step: 0 };
  }
  for (const entry of work) {
    if ((entry.toyId === priorityToyId) !== usePriority) continue;
    target -= entry.count;
    if (target < 0) return { kind: 'work', entry, step: entry.step };
  }
  throw new Error('The weighted pick ran past its candidates.');
}

/** The station finishes its work on one unit, which moves to the next step of its route. */
function finish(
  s: GameState,
  ctx: Context,
  events: GameEvent[],
  station: StationId,
  unit: Unit,
): void {
  const toyId = unit.kind === 'audience' ? unit.wish.toyId : unit.entry.toyId;
  const rule = lookup(ctx.toys, toyId, 'toy');
  const { route } = rule.toy;

  // A finished unit moves on, so what this station and the next can work on is no longer known (the
  // `queueAt` calls below clear both). Its parts can leave a toy unbuildable at every station.
  if (unit.step === 0) {
    for (const [part, needed] of rule.parts) {
      const before = s.inventory[part] ?? 0;
      const after = before - needed;
      s.inventory[part] = after;
      if (before >= ctx.stockLow && after < ctx.stockLow) {
        events.push({ type: 'stockLow', part, remaining: after });
      }
    }
    s.built += 1;
    events.push({ type: 'toyBuilt', toyId, station });
    if (refreshBuildable(s, ctx, true)) {
      for (const queue of ctx.queues.values()) queue.stalled = null;
    }
  }

  queueAt(ctx, station).waiting -= 1;
  const next = unit.step + 1;
  const nextStation = route[next];
  if (nextStation === undefined) s.wrapped += 1;
  else queueAt(ctx, nextStation).waiting += 1;

  if (unit.kind === 'audience') {
    const { wish } = unit;
    wish.station = nextStation ?? null;
    wish.progress = nextStation === undefined ? 1 : next / route.length;
    if (nextStation === undefined) {
      wish.stage = 'wrapped';
      events.push({ type: 'wishWrapped', wishId: wish.id, playerId: wish.playerId });
    }
    return;
  }

  const { region } = unit.entry;
  unit.entry.count -= 1;
  if (unit.kind === 'work') countWork(s, queueAt(ctx, station), toyId, -1);
  if (nextStation === undefined) {
    const wrapped = s.worldWrapped.find((e) => e.toyId === toyId && e.region === region);
    if (wrapped) wrapped.count += 1;
    else s.worldWrapped.push({ toyId, region, count: 1 });
    return;
  }
  const queue = queueAt(ctx, nextStation);
  countWork(s, queue, toyId, 1);
  const existing = queue.work.find((e) => e.toyId === toyId && e.region === region);
  if (existing) {
    existing.count += 1;
    return;
  }
  const entry: WorldWork = { toyId, region, step: next, count: 1 };
  const order = ctx.toyOrder;
  insertSorted(s.worldWork, entry, (a, b) => compareWork(order, a, b));
  insertSorted(queue.work, entry, (a, b) => compareWork(order, a, b));
}

/** Keeps a queue's count of world units in step with its `work` entries. */
function countWork(s: GameState, queue: Queue, toyId: string, change: number): void {
  queue.workUnits += change;
  if (toyId === s.priorityToyId) queue.priorityWorkUnits += change;
}

function insertSorted<T>(list: T[], item: T, compare: (a: T, b: T) => number): void {
  const at = list.findIndex((other) => compare(item, other) < 0);
  if (at === -1) list.push(item);
  else list.splice(at, 0, item);
}
