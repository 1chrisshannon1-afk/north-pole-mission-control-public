import {
  EXPLAIN_LINE_MAX,
  ExplainRequest,
  ModelExplanation,
  modelExplanationJsonSchema,
  type Explanation,
} from '../src/contracts';
import { EXPLAIN_PROMPT, EXPLAIN_PROMPT_VERSION } from './prompt';
import { guarded, type PlanDeps } from './plan';
import type { Context } from 'hono';

/** The message the model reads: the disaster, what it cost and the fix chosen, as plain data. */
export function explainBrief({ disaster, name, from, to, fix }: ExplainRequest): string {
  return JSON.stringify({
    disaster: name ?? disaster,
    readinessBeforePercent: from,
    readinessNowPercent: to,
    fix,
  });
}

/**
 * `POST /api/explain`: the Head Elf's one-line explanation of a round. It has the plan endpoint's
 * gate (sign-in, host, caps, post-show mode) and the same model and location. The line is refused
 * as `invalid` unless it is one line of at most `EXPLAIN_LINE_MAX` characters.
 */
export function explainHandler(deps: PlanDeps): (c: Context) => Promise<Response> {
  const schema = modelExplanationJsonSchema();
  return guarded<ExplainRequest, Explanation>(deps, {
    event: 'explain',
    promptVersion: EXPLAIN_PROMPT_VERSION,
    parse: (raw) => ExplainRequest.parse(raw),
    ask: (request, signal) =>
      deps.model.generate({ system: EXPLAIN_PROMPT, brief: explainBrief(request), schema }, signal),
    check: (text) => {
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        return null;
      }
      const parsed = ModelExplanation.safeParse(raw);
      if (!parsed.success) return null;
      const line = parsed.data.line.trim();
      if (line === '' || line.length > EXPLAIN_LINE_MAX || /[\r\n]/.test(line)) return null;
      return { source: 'ai', line };
    },
  });
}
