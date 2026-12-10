import {
  Action,
  type DisasterCard,
  type DisasterEffect,
  type GameEvent,
  type GameState,
  type Rejected,
  WORLD_PLAYER,
} from '../contracts';
import { tuningValue } from './create';
import type { StepResult } from './step';
import { nextRandom } from './random';
import { launchSleigh } from './sleigh';

const MINUTES_PER_DAY = 24 * 60;

export type ApplyResult = StepResult | Rejected;

/** True when an action did not apply; the state it was offered is unchanged. */
export function isRejected(result: ApplyResult): result is Rejected {
  return 'rejected' in result;
}

type Reason = Rejected['reason'];

/** Thrown inside `apply` to refuse an action before anything has been changed. */
class Refusal extends Error {
  constructor(readonly reason: Reason) {
    super(`Rejected: ${reason}`);
  }
}

function refuse(reason: Reason): never {
  throw new Refusal(reason);
}

/**
 * Applies one action to a copy of the state. An action that does not apply is `Rejected` with a
 * reason, and the state it was offered is untouched: every check runs before the copy is changed.
 * It never throws on bad input, including an action that is not shaped like an `Action` at all.
 * Recovery actions, `addWish` and `playDisaster` work only while the show is running, and `launch`
 * only on Christmas Eve. A launch delivers what the sleigh can carry and ends the show, so it works
 * once; the other phases belong to the showrunner.
 */
export function apply(state: GameState, action: Action): ApplyResult {
  const parsed = Action.safeParse(action);
  if (!parsed.success) return { rejected: true, reason: 'unknownTarget' };
  const next = structuredClone(state);
  const events: GameEvent[] = [];
  try {
    perform(next, parsed.data, events);
  } catch (error) {
    if (error instanceof Refusal) return { rejected: true, reason: error.reason };
    throw error;
  }
  next.log.push({ minute: next.minute, action: parsed.data });
  return { state: next, events };
}

function requirePhase(s: GameState, phase: GameState['phase']): void {
  if (s.phase !== phase) refuse('notAllowedNow');
}

function perform(s: GameState, action: Action, events: GameEvent[]): void {
  switch (action.type) {
    case 'assignTeam': {
      requirePhase(s, 'running');
      const team = s.teams.find((t) => t.id === action.teamId);
      if (team === undefined || !s.stations.some((st) => st.id === action.station)) {
        refuse('unknownTarget');
      }
      if (team.station === action.station) refuse('nothingToDo');
      team.station = action.station;
      return;
    }
    case 'cocoaBreak': {
      requirePhase(s, 'running');
      const team = s.teams.find((t) => t.id === action.teamId);
      if (team === undefined) refuse('unknownTarget');
      if (team.onBreakUntilMinute !== null) refuse('nothingToDo');
      if (team.energy >= 1 && team.outShare === 0) refuse('nothingToDo');
      team.onBreakUntilMinute = s.minute + tuningValue(s.content, 'cocoaBreakMinutes');
      team.overtimeUntilMinute = null;
      return;
    }
    case 'reorder': {
      requirePhase(s, 'running');
      if (action.quantity > tuningValue(s.content, 'reorderMaxQuantity')) refuse('limitReached');
      const delay = Math.round(tuningValue(s.content, 'reorderDelayDays') * MINUTES_PER_DAY);
      s.pendingReorders.push({
        part: action.part,
        quantity: action.quantity,
        arrivesAtMinute: s.minute + delay,
      });
      return;
    }
    case 'searchParty': {
      requirePhase(s, 'running');
      const deer = s.reindeer.find((r) => r.id === action.reindeerId);
      if (deer === undefined) refuse('unknownTarget');
      if (deer.status === 'onDuty') refuse('nothingToDo');
      deer.status = 'onDuty';
      events.push({ type: 'reindeerFound', reindeerId: deer.id });
      return;
    }
    case 'overtime': {
      requirePhase(s, 'running');
      const team = s.teams.find((t) => t.id === action.teamId);
      if (team === undefined) refuse('unknownTarget');
      if (team.onBreakUntilMinute !== null) refuse('notAllowedNow');
      if (team.overtimeUntilMinute !== null) refuse('nothingToDo');
      team.overtimeUntilMinute = s.minute + tuningValue(s.content, 'overtimeMinutes');
      return;
    }
    case 'prioritize': {
      requirePhase(s, 'running');
      if (!s.content.toys.some((toy) => toy.id === action.toyId)) refuse('unknownTarget');
      if (s.priorityToyId === action.toyId) refuse('nothingToDo');
      s.priorityToyId = action.toyId;
      return;
    }
    case 'repair': {
      requirePhase(s, 'running');
      const station = s.stations.find((st) => st.id === action.station);
      if (station === undefined) refuse('unknownTarget');
      if (station.offlineUntilMinute === null && station.speedFactor === 1) refuse('nothingToDo');
      station.offlineUntilMinute = null;
      station.speedFactor = 1;
      return;
    }
    case 'nurseTeam': {
      requirePhase(s, 'running');
      const team = s.teams.find((t) => t.id === action.teamId);
      if (team === undefined) refuse('unknownTarget');
      if (team.outShare === 0) refuse('nothingToDo');
      team.outShare = 0;
      return;
    }
    case 'clearFog': {
      requirePhase(s, 'running');
      if (!s.fogThreat) refuse('nothingToDo');
      s.fogThreat = false;
      return;
    }
    case 'addWish': {
      requirePhase(s, 'running');
      if (
        !s.content.toys.some((toy) => toy.id === action.toyId) ||
        !s.content.cities.some((city) => city.id === action.cityId)
      ) {
        refuse('unknownTarget');
      }
      s.audienceWishes.push({
        id: `wish-${String(s.audienceWishes.length + 1)}`,
        playerId: action.playerId,
        toyId: action.toyId,
        cityId: action.cityId,
        stage: 'queued',
        station: null,
        progress: 0,
      });
      // A wish from the room starts a craze: more of the same toy is ordered in its region, so a
      // room that wishes a lot gives the elves more to build. Only the room's first wishes do, so
      // a big room cannot bury the workshop; the world's own wishes never do.
      const rush = tuningValue(s.content, 'wishRushOrders');
      const fromRoom = s.audienceWishes.filter((w) => w.playerId !== WORLD_PLAYER).length;
      if (
        rush > 0 &&
        action.playerId !== WORLD_PLAYER &&
        fromRoom <= tuningValue(s.content, 'wishRushWishes')
      ) {
        const region = s.content.cities.find((city) => city.id === action.cityId)?.region;
        const entry = s.worldDemand.find((d) => d.toyId === action.toyId && d.region === region);
        if (entry !== undefined) entry.count += rush;
        else if (region !== undefined) {
          s.worldDemand.push({ toyId: action.toyId, region, count: rush });
        }
      }
      return;
    }
    case 'playDisaster': {
      requirePhase(s, 'running');
      const card = s.content.disasters.find((d) => d.id === action.disaster);
      if (card === undefined) refuse('unknownTarget');
      strike(s, card, action.playerId, events);
      return;
    }
    case 'setSpeed':
      if (s.speed === action.speed) refuse('nothingToDo');
      s.speed = action.speed;
      return;
    case 'pause':
      if (s.paused === action.paused) refuse('nothingToDo');
      s.paused = action.paused;
      return;
    case 'launch':
      requirePhase(s, 'christmasEve');
      launchSleigh(s, events);
      return;
  }
}

/** A disaster lands: its effect is applied to the state, and it becomes the last one played. */
function strike(
  s: GameState,
  card: DisasterCard,
  by: string | undefined,
  events: GameEvent[],
): void {
  applyEffect(s, card.effect);
  s.lastDisaster = card.id;
  events.push(
    by === undefined
      ? { type: 'disasterStruck', disaster: card.id }
      : { type: 'disasterStruck', disaster: card.id, by },
  );
}

function applyEffect(s: GameState, effect: DisasterEffect): void {
  switch (effect.kind) {
    case 'stationOffline': {
      const station = s.stations.find((st) => st.id === effect.station);
      if (station === undefined) refuse('unknownTarget');
      const until = s.minute + Math.round(effect.days * MINUTES_PER_DAY);
      station.offlineUntilMinute = Math.max(station.offlineUntilMinute ?? 0, until);
      return;
    }
    case 'teamOut': {
      if (s.teams.length === 0) refuse('unknownTarget');
      const draw = nextRandom(s.rng);
      s.rng = draw.rng;
      const team = s.teams[Math.floor(draw.value * s.teams.length)];
      if (team === undefined) throw new Error('The weighted pick ran past its candidates.');
      team.outShare = Math.max(team.outShare, effect.fraction);
      return;
    }
    case 'stockZero':
      s.inventory[effect.part] = 0;
      return;
    case 'stockLoss':
      s.inventory[effect.part] = Math.floor(
        (s.inventory[effect.part] ?? 0) * (1 - effect.fraction),
      );
      return;
    case 'reindeerMissing': {
      const deer = s.reindeer.find((r) => r.id === effect.reindeerId);
      if (deer === undefined) refuse('unknownTarget');
      deer.status = 'missing';
      return;
    }
    case 'fogThreat':
      s.fogThreat = true;
      return;
    case 'extraWishes': {
      if (!s.content.toys.some((toy) => toy.id === effect.toyId)) refuse('unknownTarget');
      const regions = [...new Set(s.content.cities.map((city) => city.region))];
      const each = Math.floor(effect.count / regions.length);
      const extra = effect.count % regions.length;
      regions.forEach((region, i) => {
        const count = each + (i < extra ? 1 : 0);
        if (count === 0) return;
        const entry = s.worldDemand.find((e) => e.toyId === effect.toyId && e.region === region);
        if (entry) entry.count += count;
        else s.worldDemand.push({ toyId: effect.toyId, region, count });
      });
      return;
    }
    case 'stationSlowdown': {
      const station = s.stations.find((st) => st.id === effect.station);
      if (station === undefined) refuse('unknownTarget');
      station.speedFactor = Math.min(station.speedFactor, effect.factor);
      return;
    }
    case 'energyLoss':
      for (const team of s.teams) team.energy = Math.max(0, team.energy - effect.amount);
      return;
  }
}
