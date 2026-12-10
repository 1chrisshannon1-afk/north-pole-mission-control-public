import { PlanRequest, type GameState } from '../contracts';
import { planPlaybook } from '../sim-core';

/** What a planner is asked: the brief, and the state it describes. */
export interface PlannerRequest {
  state: GameState;
  brief: string;
}

/**
 * The port to whatever writes a plan. It answers with what it was given, unchecked: the Head Elf
 * checks it against the schema and the engine before anyone sees it. It stops when the signal aborts.
 */
export interface Planner {
  plan(request: PlannerRequest, signal: AbortSignal): Promise<unknown>;
}

/** The local adapter: the built-in playbook, which needs no network. */
export const playbookPlanner: Planner = {
  plan: ({ state }) => Promise.resolve(planPlaybook(state)),
};

export interface HttpPlannerOptions {
  /** The plan endpoint; the service's own by default. */
  url?: string;
  fetch?: typeof globalThis.fetch;
  /** Headers to add to each call, such as the caller's sign-in token. */
  headers?: () => Promise<Record<string, string>>;
}

/**
 * The cloud adapter: posts the brief to the service's `POST /api/plan`, where the model writes the
 * plan. A plan that comes back is labelled as the AI's. A refused call or a failed request throws; a
 * body that is not JSON comes back as its text, so the schema check fails it.
 */
export function httpPlanner(options: HttpPlannerOptions = {}): Planner {
  const url = options.url ?? '/api/plan';
  const send = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  return {
    async plan({ brief }, signal) {
      const body: PlanRequest = PlanRequest.parse({ brief });
      const response = await send(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await options.headers?.()) },
        body: JSON.stringify(body),
        signal,
      });
      if (!response.ok) throw new Error(`POST ${url} answered ${String(response.status)}.`);
      const text = await response.text();
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        return text;
      }
      return typeof raw === 'object' && raw !== null && !Array.isArray(raw)
        ? { ...raw, source: 'ai' }
        : raw;
    },
  };
}
