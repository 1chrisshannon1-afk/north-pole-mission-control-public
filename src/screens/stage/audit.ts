// The show's audit: every call to the AI with what went in and what came out, kept while the show runs,
// and a plain page that sets it beside the room's wishes and disasters. It proves what the AI did.
import {
  Plan,
  type ExplainRequest,
  type GameState,
  type HeadElfAnswer,
  type PlayerRecord,
  type RecoveryAction,
} from '../../contracts';
import { askHeadElf, checkLine, planGain, type Explainer, type Planner } from '../../head-elf';
import { REPLAY_PLAYLIST_URL } from '../../content';
import type { Ending } from '../../showrunner';
import { forecast, planPlaybook, tuningValue } from '../../sim-core';
import { themeCss, v } from '../../ui-kit';
import { describeAction } from './headElfModel';

/** One time the Head Elf was asked for a plan. */
export interface PlanCall {
  kind: 'plan';
  day: number;
  /** The disaster open when it was asked, or null between rounds. */
  disaster: string | null;
  /** Readiness when it was asked, 0 to 100. */
  before: number;
  /** The rule book's (playbook's) plan for the same moment, and the Readiness it reaches. */
  playbook: { steps: RecoveryAction[]; readiness: number } | null;
  /** The text sent to the AI, word for word; null when no request went out. */
  brief: string | null;
  /** What the AI sent back, unchanged; null until it answers. */
  raw: unknown;
  /** Why no answer came back (the request failed), or null. */
  error: string | null;
  /** How long the AI took, in milliseconds, or null if it never answered. */
  ms: number | null;
  /** The Readiness the AI's plan reaches when tried on a copy of the workshop, or null if it could not be tried. */
  aiReadiness: number | null;
  /** What the stage showed: the plan and, when the rule book stood in, why. */
  answer: HeadElfAnswer | null;
  /** Why no plan could be made at all, or null. */
  failed: string | null;
}

/** One time the AI was asked for the line that explains a disaster. */
export interface ExplainCall {
  kind: 'explain';
  day: number;
  request: ExplainRequest;
  raw: unknown;
  error: string | null;
  ms: number | null;
  /** The line the check let through, or null if the script stood in. */
  passed: string | null;
}

/** The presenter accepted a plan for a round: the steps the room's taps would carry out. */
export interface Accepted {
  kind: 'accepted';
  day: number;
  roundId: string;
  disaster: string;
  steps: RecoveryAction[];
}

export type AuditEntry = PlanCall | ExplainCall | Accepted;

export interface AuditLog {
  entries: AuditEntry[];
}

export function createAuditLog(): AuditLog {
  return { entries: [] };
}

const dayOf = (state: GameState): number =>
  tuningValue(state.content, 'firstDay') + Math.floor(state.minute / (24 * 60));

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Asks the Head Elf as the stage does, and writes down the whole exchange: the rule book's plan, the
 * text sent to the AI, its raw answer and time, the Readiness its plan reaches on a copy of the
 * workshop, and what the stage was given to show.
 */
export async function auditedAsk(
  log: AuditLog,
  state: GameState,
  planner: Planner,
  now: () => number,
): Promise<HeadElfAnswer> {
  const before = forecast(state).readiness;
  let playbook: PlanCall['playbook'] = null;
  try {
    const steps = planPlaybook(state).steps;
    const gain = planGain(state, steps);
    playbook = { steps: steps.map((s) => s.action), readiness: before + (gain ?? 0) };
  } catch {
    // Nothing the rule book could do raises the forecast: there is no baseline to show.
  }
  const call: PlanCall = {
    kind: 'plan',
    day: dayOf(state),
    disaster: state.round === null ? null : state.round.disaster,
    before,
    playbook,
    brief: null,
    raw: null,
    error: null,
    ms: null,
    aiReadiness: null,
    answer: null,
    failed: null,
  };
  log.entries.push(call);
  const recording: Planner = {
    plan: (request, signal) => {
      call.brief = request.brief;
      const started = now();
      return planner.plan(request, signal).then(
        (raw) => {
          call.raw = raw;
          call.ms = Math.round(now() - started);
          const parsed = Plan.safeParse(raw);
          if (parsed.success) {
            const gain = planGain(
              state,
              parsed.data.steps.map((s) => ({ ...s })),
            );
            call.aiReadiness = gain === null ? null : before + gain;
          }
          return raw;
        },
        (error: unknown) => {
          call.error = reason(error);
          call.ms = Math.round(now() - started);
          throw error;
        },
      );
    },
  };
  try {
    const answer = await askHeadElf(state, recording);
    call.answer = answer;
    return answer;
  } catch (error) {
    call.failed = reason(error);
    throw error;
  }
}

/** The explainer the stage uses, writing down each request, the raw answer, its time and whether the check passed it. */
export function auditedExplainer(
  log: AuditLog,
  explainer: Explainer,
  state: () => GameState,
  now: () => number,
): Explainer {
  return (request, signal) => {
    const game = state();
    const call: ExplainCall = {
      kind: 'explain',
      day: dayOf(game),
      request,
      raw: null,
      error: null,
      ms: null,
      passed: null,
    };
    log.entries.push(call);
    const started = now();
    return explainer(request, signal).then(
      (raw) => {
        call.raw = raw;
        call.ms = Math.round(now() - started);
        call.passed = checkLine(game, request.disaster, raw);
        return raw;
      },
      (error: unknown) => {
        call.error = reason(error);
        call.ms = Math.round(now() - started);
        throw error;
      },
    );
  };
}

/** Writes down the steps the presenter accepted for a round. */
export function recordAccepted(
  log: AuditLog,
  state: GameState,
  steps: readonly RecoveryAction[] | null,
): void {
  if (steps === null || state.round === null) return;
  log.entries.push({
    kind: 'accepted',
    day: dayOf(state),
    roundId: state.round.id,
    disaster: state.round.disaster,
    steps: [...steps],
  });
}

const esc = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** JSON text of a value, escaped; `undefined` (which JSON cannot write) reads as nothing. */
const json = (value: unknown): string =>
  value === undefined ? '(nothing)' : esc(JSON.stringify(value, null, 2));

const pct = (n: number | null): string => (n === null ? '—' : `${String(Math.round(n))}%`);

const SOURCE_TEXT: Partial<Record<string, string>> = {
  timeout: 'The AI took longer than the time limit, so the rule book’s plan was shown.',
  unreachable: 'The AI could not be reached, so the rule book’s plan was shown.',
  invalid: 'The AI’s answer did not match the allowed actions, so the rule book’s plan was shown.',
  actionRejected:
    'One of the AI’s steps was refused by the game’s rules, so the rule book’s plan was shown.',
  weak: 'Tried on a copy of the workshop, the AI’s plan won back less than the rule book’s, so the rule book’s plan was shown.',
};

/**
 * The audit as a plain page: the show's result, every wish the room made, every disaster and how it
 * ended, and every AI exchange with what went in, what came out and what the game decided.
 */
export function auditReport(input: {
  log: AuditLog;
  state: GameState;
  players: readonly PlayerRecord[];
  ending: Ending | null;
  now: Date;
}): string {
  const { log, state, players, ending, now } = input;
  const name = (id: string | undefined): string =>
    id === undefined
      ? 'the stage or the Grinch'
      : (players.find((p) => p.uid === id)?.elfName ?? 'a player');
  const toy = (id: string) => state.content.toys.find((t) => t.id === id)?.name ?? id;
  const city = (id: string) => state.content.cities.find((c) => c.id === id)?.name ?? id;
  const disaster = (id: string) => state.content.disasters.find((d) => d.id === id)?.name ?? id;
  const steps = (actions: readonly RecoveryAction[]) =>
    actions.length === 0
      ? '<p>(none)</p>'
      : `<ol>${actions.map((a) => `<li>${esc(describeAction(state, a))}</li>`).join('')}</ol>`;

  const room = state.audienceWishes.filter((w) => w.playerId !== 'world');
  const world = state.audienceWishes.filter((w) => w.playerId === 'world');
  const accepted = log.entries.filter((e): e is Accepted => e.kind === 'accepted');
  const plans = log.entries.filter((e): e is PlanCall => e.kind === 'plan');
  const lines = log.entries.filter((e): e is ExplainCall => e.kind === 'explain');

  const wishRows = room
    .map(
      (w, i) =>
        `<tr><td>${String(i + 1)}</td><td>${esc(name(w.playerId))}</td><td>${esc(toy(w.toyId))}</td><td>${esc(city(w.cityId))}</td><td>${esc(w.stage)}</td></tr>`,
    )
    .join('');

  const roundRows = state.roundHistory
    .map((r, i) => {
      const plan = accepted.find((a) => a.roundId === r.id);
      const outcome =
        r.outcome === 'fixedByRoom'
          ? 'Fixed by the room'
          : r.outcome === 'missed'
            ? 'Missed'
            : r.outcome;
      const carried =
        plan === undefined
          ? 'The disaster’s own fix only'
          : r.outcome === 'fixedByRoom'
            ? `The Head Elf’s plan (${plan.steps.map((s) => describeAction(state, s)).join('; ')}), then the disaster’s own fix`
            : 'Nothing: a plan was accepted but the room did not fill the meter';
      return `<tr><td>${String(i + 1)}</td><td>${esc(disaster(r.disaster))}</td><td>${esc(name(r.playerId))}</td><td>${String(r.taps)} / ${String(r.tapTarget)}</td><td>${esc(outcome)}</td><td>${esc(carried)}</td></tr>`;
    })
    .join('');

  const planSections = plans
    .map((p, i) => {
      const verdict =
        p.failed !== null
          ? `No plan could be made: ${esc(p.failed)}`
          : p.answer === null
            ? 'Still waiting for an answer when this page was made.'
            : p.answer.fallback === null
              ? '<strong>The AI’s plan was used.</strong> Tried on a copy of the workshop, it won back at least as much as the rule book’s.'
              : esc(SOURCE_TEXT[p.answer.fallback] ?? p.answer.fallback);
      const shown =
        p.answer === null
          ? ''
          : `<h4>What the stage showed (${p.answer.plan.source === 'ai' ? 'badged AI plan' : 'badged Backup playbook'})</h4>${steps(p.answer.plan.steps.map((s) => s.action))}<p class="note">${esc(p.answer.plan.narration)}</p>`;
      return `<section class="call">
<h3>Head Elf call ${String(i + 1)}: December ${String(p.day)}${p.disaster === null ? '' : `, during “${esc(disaster(p.disaster))}”`}</h3>
<table class="facts">
<tr><th>Readiness when asked</th><td>${pct(p.before)}</td></tr>
<tr><th>Rule book’s plan reaches</th><td>${pct(p.playbook?.readiness ?? null)}</td></tr>
<tr><th>AI’s plan reaches (tried on a copy)</th><td>${pct(p.aiReadiness)}</td></tr>
<tr><th>AI answered in</th><td>${p.ms === null ? 'no answer' : `${String(p.ms)} ms`}${p.error === null ? '' : ` (${esc(p.error)})`}</td></tr>
</table>
<h4>The rule book’s plan (the baseline the AI is shown)</h4>
${p.playbook === null ? '<p>(none)</p>' : steps(p.playbook.steps)}
<h4>What the game decided</h4>
<p>${verdict}</p>
${shown}
<details><summary>Exactly what was sent to the AI</summary><pre>${esc(p.brief ?? '(nothing was sent)')}</pre></details>
<details><summary>Exactly what the AI sent back</summary><pre>${p.brief === null ? '(nothing)' : json(p.raw)}</pre></details>
</section>`;
    })
    .join('');

  const lineRows = lines
    .map(
      (l) =>
        `<tr><td>December ${String(l.day)}</td><td>${esc(l.request.name ?? disaster(l.request.disaster))}: ${String(l.request.from)}% → ${String(l.request.to)}%, fix “${esc(l.request.fix)}”</td><td>${l.error !== null ? esc(`No answer: ${l.error}`) : `<pre>${json(l.raw)}</pre>`}</td><td>${l.ms === null ? '—' : `${String(l.ms)} ms`}</td><td>${l.passed === null ? 'Scripted line shown (the AI’s was late, missing or refused)' : 'Shown, badged AI'}</td></tr>`,
    )
    .join('');

  const result =
    ending === null
      ? 'The show has not ended yet.'
      : `${esc(ending.outcome === 'saved' ? 'Christmas saved' : ending.outcome === 'justSaved' ? 'Christmas saved, just' : 'Christmas cancelled')} at ${pct(ending.readiness)}. ${esc(ending.reason)}`;

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>North Pole Mission Control: the show’s audit</title>
<style>
${themeCss()}
body{font-family:Georgia,serif;line-height:${v.leading.normal};max-width:${v.size.galleryMax};margin:${v.space.s6} auto;padding:0 ${v.space.s4};color:${v.colour.code};background:${v.colour.paper}}
h2{margin-top:${v.space.s7};border-bottom:${v.line.thick} solid ${v.colour.code}}h3{margin-top:${v.space.s6}}
table{border-collapse:collapse;width:100%;margin:${v.space.s2} 0}td,th{border:${v.line.hairline} solid ${v.colour.border};padding:${v.space.s1} ${v.space.s2};text-align:left;vertical-align:top}
.facts{width:auto}.call{border-left:${v.line.focus} solid ${v.colour.code};padding-left:${v.space.s4};margin:${v.space.s5} 0}
pre{white-space:pre-wrap;word-break:break-word;border:${v.line.hairline} solid ${v.colour.border};padding:${v.space.s2}}
.note{font-style:italic}summary{cursor:pointer;font-weight:${v.weight.bold};margin:${v.space.s1} 0}
</style></head><body>
<h1>The show’s audit</h1>
<p>North Pole Mission Control, ${esc(now.toLocaleString())}. Game seed ${String(state.seed)} (a fresh one each show).</p>
<p><strong>Result:</strong> ${result}</p>
<p><strong>Watch:</strong> the AI-narrated replay of each show is posted to <a href="${REPLAY_PLAYLIST_URL}">${esc(REPLAY_PLAYLIST_URL)}</a>.</p>
<p>This page records what the room did and every exchange with the AI (Gemini): what it was sent, what it answered, and what the game decided. It covers this stage window since the show began.</p>

<h2>How the AI decides, in one paragraph</h2>
<p>When the presenter asks the Head Elf, the game sends Gemini the state of the workshop as text (below, word for word), the nine actions it may use, and the plan the game’s own rule book would make. Gemini answers with a plan. Before anyone sees it, the game tries that plan on a copy of the workshop. If it wins back at least as much as the rule book’s plan, and arrives in time, the stage shows it as the AI plan; otherwise the rule book’s plan is shown and badged Backup playbook. A plan only changes the workshop if the presenter accepts it and the room’s taps fill the meter.</p>

<h2>Wishes from the room (${String(room.length)})</h2>
${room.length === 0 ? '<p>The room made no wishes.</p>' : `<table><tr><th>#</th><th>Elf</th><th>Toy</th><th>For</th><th>Where it ended</th></tr>${wishRows}</table>`}
<p>The world also sent ${String(world.length)} wishes of its own during the show. Each of the room’s first ${String(tuningValue(state.content, 'wishRushWishes'))} wishes also ordered ${String(tuningValue(state.content, 'wishRushOrders'))} more of the same toy, which is extra work for the elves.</p>

<h2>Disasters (${String(state.roundHistory.length)})</h2>
${state.roundHistory.length === 0 ? '<p>No disaster struck.</p>' : `<table><tr><th>#</th><th>Disaster</th><th>Played by</th><th>Taps</th><th>Outcome</th><th>What the taps carried out</th></tr>${roundRows}</table>`}

<h2>The Head Elf’s plans (${String(plans.length)} calls)</h2>
${plans.length === 0 ? '<p>The Head Elf was not asked during this show.</p>' : planSections}

<h2>The AI’s line for each disaster (${String(lines.length)} calls)</h2>
<p>When a disaster lands, Gemini is told the disaster, how far Readiness fell and the fix the rules chose, and writes one line. The game refuses a line that names any other fix.</p>
${lines.length === 0 ? '<p>No line was asked for (no AI service is configured, or no disaster struck).</p>' : `<table><tr><th>When</th><th>Sent</th><th>The AI answered</th><th>Time</th><th>On the stage</th></tr>${lineRows}</table>`}
</body></html>`;
}

/** Opens the audit in a new tab, as its own page. */
export function openAuditReport(html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  window.open(url, '_blank', 'noopener');
}
