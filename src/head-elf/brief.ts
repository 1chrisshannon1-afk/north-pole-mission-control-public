import {
  PART_IDS,
  PLAN_BRIEF_MAX_CHARS,
  recoveryActionJsonSchema,
  type Forecast,
  type GameState,
  type Plan,
  type Shortfall,
} from '../contracts';
import { tuningValue } from '../sim-core';
import { partLabel } from './names';

const MINUTES_PER_DAY = 24 * 60;

/**
 * The brief's length in tokens, estimated conservatively at three characters a token, so a brief of
 * `PLAN_BRIEF_MAX_CHARS` is 1,500 tokens.
 */
export function briefTokens(brief: string): number {
  return Math.ceil((brief.length * 1500) / PLAN_BRIEF_MAX_CHARS);
}

/** The plan the planner has to match or beat: the playbook's steps, and the Readiness they reach. */
export interface Baseline {
  steps: Plan['steps'];
  /** The forecast after the steps, in percent. */
  readiness: number;
}

/**
 * Leaves out of the schema in the brief what the model's own answer schema already enforces and
 * the plan check repeats, so the brief stays inside its token limit as the actions grow in number.
 */
const OMITTED_KEYS = new Set([
  '$schema',
  'additionalProperties',
  'minLength',
  'minimum',
  'maximum',
]);

function promptKeys(key: string, value: unknown): unknown {
  return OMITTED_KEYS.has(key) ? undefined : value;
}

/**
 * The compact brief the planner works from: the time left, the forecast and its shortfalls, the state
 * of every station, team, reindeer and part, the toys' routes, what each action does, the playbook's
 * plan as the baseline the answer is checked against, and the allowed actions as a JSON Schema
 * generated from the contracts. Everything is summed per part, station, team or reindeer and rounded
 * to whole numbers, so its length depends on the content and not on how many wishes or reorders the
 * game holds. The same state, forecast and baseline always give the same brief.
 */
export function buildBrief(state: GameState, forecast: Forecast, baseline: Baseline): string {
  const { content, minute } = state;
  const tuning = (key: string) => tuningValue(content, key);
  const eve = (tuning('christmasEveDay') - tuning('firstDay')) * MINUTES_PER_DAY;
  const day = tuning('firstDay') + Math.floor(minute / MINUTES_PER_DAY);
  const hours = (until: number) => Math.max(0, Math.round((until - minute) / 60));
  const pct = (share: number) => Math.round(share * 100);
  const stationName = (id: string) => content.stations.find((s) => s.id === id)?.name ?? id;
  const teamName = (id: string) => content.teams.find((t) => t.id === id)?.name ?? id;
  const reindeerName = (id: string) => content.reindeer.find((r) => r.id === id)?.name ?? id;
  const toyName = (id: string) => content.toys.find((t) => t.id === id)?.name ?? id;

  const stations = state.stations.map((s) => {
    const down = s.offlineUntilMinute === null ? 0 : hours(s.offlineUntilMinute);
    return `${stationName(s.id)} ${String(pct(s.speedFactor))} ${String(down)}`;
  });
  const teams = state.teams.map((t) => {
    const status =
      t.onBreakUntilMinute !== null
        ? `break${String(hours(t.onBreakUntilMinute))}`
        : t.overtimeUntilMinute !== null
          ? `overtime${String(hours(t.overtimeUntilMinute))}`
          : '-';
    return `${teamName(t.id)} ${stationName(t.station)} ${String(pct(t.energy))} ${String(pct(t.outShare))} ${status}`;
  });
  const missing = state.reindeer
    .filter((r) => r.status === 'missing')
    .map((r) => reindeerName(r.id));
  const guides = content.reindeer.filter((r) => r.guidesThroughFog).map((r) => r.name);
  const parts = PART_IDS.map((part) => {
    const ordered = state.pendingReorders
      .filter((r) => r.part === part)
      .reduce((sum, r) => sum + r.quantity, 0);
    return `${partLabel(part)} ${String(state.inventory[part] ?? 0)} ${String(ordered)}`;
  });
  const toys = content.toys.map((toy) => `${toy.name}: ${toy.route.map(stationName).join('>')}`);

  // The actions take ids, so the brief says once where an id is not simply the name in lower case.
  const odd = [...content.stations, ...content.teams, ...content.reindeer, ...content.toys]
    .filter((item) => item.id !== item.name.toLowerCase().replace(/^team /, ''))
    .filter((item) => item.id !== item.name.toLowerCase())
    .map((item) => `${item.name}=${item.id}`);
  const shortfall = (s: Shortfall): string => {
    const name =
      s.kind === 'station'
        ? stationName(s.station)
        : s.kind === 'part'
          ? partLabel(s.part)
          : reindeerName(s.reindeerId);
    return `${name} ${String(s.wishes)}`;
  };

  return [
    'You are the Head Elf. Propose a recovery plan: 1 to 5 actions, in order, each raising the forecast, with a one-line reason each and a short narration. Use names, never ids, in reasons and narration; ids only in action fields.',
    `Now: December ${String(day)}, ${String(hours(eve))} hours to Christmas Eve. Forecast: ${String(Math.round(forecast.readiness))}%.`,
    `Shortfalls (wishes lost): ${forecast.shortfalls.map(shortfall).join(', ') || 'none'}.`,
    `Stations (name speed% offlineHours): ${stations.join('; ')}.`,
    `Teams (name station energy% out% status+hours): ${teams.join('; ')}.`,
    `Reindeer missing: ${missing.join(', ') || 'none'}. Fog: ${state.fogThreat ? 'yes' : 'no'}; fog guides: ${guides.join(', ') || 'none'}.`,
    `Parts (name stock onOrder): ${parts.join('; ')}.`,
    `Toys (name: route): ${toys.join('; ')}. Priority: ${state.priorityToyId === null ? 'none' : toyName(state.priorityToyId)}.`,
    `Action ids: ${odd.join('; ')}; other ids: the name in lower case, no "Team ".`,
    `Actions: repair fixes a station; assignTeam moves a team; cocoaBreak rests a team ${String(tuning('cocoaBreakMinutes'))} min to full strength; overtime works a team ${String(tuning('overtimeRateBoost'))}x for ${String(tuning('overtimeMinutes'))} min, tiring it ${String(tuning('overtimeDrainMultiplier'))}x; reorder up to ${String(tuning('reorderMaxQuantity'))} of a part, arriving in ${String(tuning('reorderDelayDays'))} days; searchParty finds a reindeer; prioritize builds one toy first; nurseTeam heals a sick team; clearFog ends fog.`,
    `Baseline, the playbook's plan, which takes Readiness to ${String(Math.round(baseline.readiness))}%; match or beat it: ${JSON.stringify(baseline.steps.map(({ action }) => action))}.`,
    `Action schema: ${JSON.stringify(recoveryActionJsonSchema(), promptKeys)}`,
  ].join('\n');
}
