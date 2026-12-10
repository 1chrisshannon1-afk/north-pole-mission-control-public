import {
  EXPLAIN_LINE_MAX,
  EXPLAIN_PATH,
  Explanation,
  ExplainRequest,
  type DisasterId,
  type ExplainSource,
  type GameState,
} from '../contracts';
import { tuningValue } from '../sim-core';
import { withDisplayNames } from './names';

/** What the stage shows for a round: the line, who wrote it, and why the script stood in if it did. */
export interface RoundExplanation {
  line: string;
  source: ExplainSource;
  /** Why the line is scripted: `null` when the AI wrote it. */
  fallback: 'noCredentials' | 'timeout' | 'unreachable' | 'refused' | null;
}

/** The port to whatever writes the line. It answers with what it was given, unchecked. */
export type Explainer = (request: ExplainRequest, signal: AbortSignal) => Promise<unknown>;

/** An explainer throws this when there are no host credentials to ask with: the script stands in and says so. */
export class NoHostCredentials extends Error {}

/** The scripted line of a disaster, from the content. */
export function scriptedLine(state: GameState, disaster: DisasterId): string {
  const card = state.content.disasters.find((d) => d.id === disaster);
  if (card === undefined) throw new Error(`No disaster card for ${disaster}.`);
  return card.explanation ?? card.line;
}

/** The request for a round: the disaster, readiness before and now in whole percent, and its fix. */
export function explainRequest(
  state: GameState,
  disaster: DisasterId,
  before: number,
  now: number,
): ExplainRequest {
  const card = state.content.disasters.find((d) => d.id === disaster);
  if (card === undefined) throw new Error(`No disaster card for ${disaster}.`);
  const pct = (n: number) => Math.min(100, Math.max(0, Math.round(n * 100)));
  return { disaster, name: card.name, from: pct(before), to: pct(now), fix: card.fix.label };
}

/**
 * Checks a line the AI wrote: one line, not too long, and no other disaster's fix or recovery action
 * named (the game's rules choose the fix, never the model). Returns the line to show, or null.
 */
export function checkLine(state: GameState, disaster: DisasterId, raw: unknown): string | null {
  const parsed = Explanation.safeParse(raw);
  if (!parsed.success) return null;
  const line = withDisplayNames(state, parsed.data.line.trim());
  if (line === '' || line.length > EXPLAIN_LINE_MAX || /[\r\n]/.test(line)) return null;
  const lower = line.toLowerCase();
  const own = state.content.disasters.find((d) => d.id === disaster);
  const ownTypes = new Set(own?.fix.actions.map((a) => a.type));
  for (const card of state.content.disasters) {
    if (card.id === disaster) continue;
    if (lower.includes(card.fix.label.toLowerCase())) return null;
    for (const action of card.fix.actions) {
      if (!ownTypes.has(action.type) && lower.includes(action.type.toLowerCase())) return null;
    }
  }
  return line;
}

/**
 * The line for a round. The script is the answer if there is no way to ask (`explainer` null), if the
 * AI is late (`planTimeoutSeconds`), fails, or writes a line the check refuses; the answer says which.
 */
export async function explainRound(
  state: GameState,
  disaster: DisasterId,
  before: number,
  now: number,
  explainer: Explainer | null,
  timeoutMs: number = tuningValue(state.content, 'planTimeoutSeconds') * 1000,
): Promise<RoundExplanation> {
  const scripted = (fallback: RoundExplanation['fallback']): RoundExplanation => ({
    line: scriptedLine(state, disaster),
    source: 'scripted',
    fallback,
  });
  if (explainer === null) return scripted('noCredentials');
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => {
      resolve('timeout');
      controller.abort();
    }, timeoutMs);
  });
  try {
    const answer = explainer(explainRequest(state, disaster, before, now), controller.signal).then(
      (raw) => ({ raw }),
      (error: unknown) =>
        error instanceof NoHostCredentials ? ('noCredentials' as const) : ('unreachable' as const),
    );
    const reply = await Promise.race([answer, late]);
    if (typeof reply === 'string') return scripted(reply);
    const line = checkLine(state, disaster, reply.raw);
    return line === null ? scripted('refused') : { line, source: 'ai', fallback: null };
  } catch {
    return scripted('unreachable');
  } finally {
    clearTimeout(timer);
  }
}

export interface HttpExplainerOptions {
  url?: string;
  fetch?: typeof globalThis.fetch;
  headers?: () => Promise<Record<string, string>>;
}

/** The cloud adapter: posts the request to `POST /api/explain`. A refused call throws. */
export function httpExplainer(options: HttpExplainerOptions = {}): Explainer {
  const url = options.url ?? EXPLAIN_PATH;
  const send = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  return async (request, signal) => {
    const response = await send(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await options.headers?.()) },
      body: JSON.stringify(ExplainRequest.parse(request)),
      signal,
    });
    if (!response.ok) throw new Error(`POST ${url} answered ${String(response.status)}.`);
    return (await response.json()) as unknown;
  };
}
