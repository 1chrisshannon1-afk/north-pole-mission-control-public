import {
  Plan,
  type Forecast,
  type GameState,
  type HeadElfAnswer,
  type PlanFallbackReason,
} from '../contracts';
import { apply, forecast, isRejected, planPlaybook, tuningValue } from '../sim-core';
import { buildBrief } from './brief';
import { withDisplayNames } from './names';
import type { Planner } from './planner';

/**
 * How many points of Readiness the steps win back, applied in order to the state: the forecast after
 * them less the forecast before. Null if one of them does not apply.
 */
export function planGain(
  state: GameState,
  steps: Plan['steps'],
  before: Forecast = forecast(state),
): number | null {
  let current = state;
  for (const { action } of steps) {
    const result = apply(current, action);
    if (isRejected(result)) return null;
    current = result.state;
  }
  return forecast(current).readiness - before.readiness;
}

/**
 * The engine's check of a planner's answer: it matches the plan schema, every action applies cleanly
 * in order, and its forecast gain reaches `bar`.
 */
export function verifyPlan(
  state: GameState,
  raw: unknown,
  bar: number,
  before: Forecast = forecast(state),
): { plan: Plan } | { reason: Extract<PlanFallbackReason, 'invalid' | 'actionRejected' | 'weak'> } {
  const parsed = Plan.safeParse(raw);
  if (!parsed.success) return { reason: 'invalid' };
  const gain = planGain(state, parsed.data.steps, before);
  if (gain === null) return { reason: 'actionRejected' };
  if (gain < bar) return { reason: 'weak' };
  return { plan: parsed.data };
}

export interface AskOptions {
  /** How long the planner has; the content's `planTimeoutSeconds` by default. */
  timeoutMs?: number;
}

/**
 * Asks the planner for a plan and checks it. The bar is the forecast gain of the playbook's plan for
 * the same state, and the brief shows the planner that plan as the baseline to match or beat. A plan that fails the check, comes too late, or cannot be fetched is replaced by
 * the playbook's, and the answer says why. Only while the show is running, as for the playbook.
 */
export async function askHeadElf(
  state: GameState,
  planner: Planner,
  options: AskOptions = {},
): Promise<HeadElfAnswer> {
  const before = forecast(state);
  const playbook = planPlaybook(state);
  const bar = planGain(state, playbook.steps, before);
  if (bar === null) throw new Error('The playbook wrote a plan that does not apply.');
  const timeoutMs = options.timeoutMs ?? tuningValue(state.content, 'planTimeoutSeconds') * 1000;

  const baseline = { steps: playbook.steps, readiness: before.readiness + bar };
  const brief = buildBrief(state, before, baseline);
  const reply = await withTimeout(planner, state, brief, timeoutMs);
  const fallback = (reason: PlanFallbackReason): HeadElfAnswer => ({
    plan: playbook,
    fallback: reason,
  });
  if (reply === 'timeout' || reply === 'unreachable') return fallback(reply);
  const checked = verifyPlan(state, reply.raw, bar, before);
  return 'plan' in checked
    ? { plan: named(state, checked.plan), fallback: null }
    : fallback(checked.reason);
}

/** The plan with the words the model wrote shown by display names: the brief asks for them, this makes sure. */
function named(state: GameState, plan: Plan): Plan {
  return {
    ...plan,
    steps: plan.steps.map((step) => ({ ...step, reason: withDisplayNames(state, step.reason) })),
    narration: withDisplayNames(state, plan.narration),
  };
}

async function withTimeout(
  planner: Planner,
  state: GameState,
  brief: string,
  ms: number,
): Promise<{ raw: unknown } | 'timeout' | 'unreachable'> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      // Settle first, so the planner's own failure on the abort cannot win the race.
      resolve('timeout');
      controller.abort();
    }, ms);
  });
  const answer = planner.plan({ state, brief }, controller.signal).then(
    (raw) => ({ raw }),
    () => 'unreachable' as const,
  );
  try {
    return await Promise.race([answer, late]);
  } finally {
    clearTimeout(timer);
  }
}
