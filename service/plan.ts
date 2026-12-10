import type { Context } from 'hono';
import {
  ModelPlan,
  PLAN_ERROR_STATUS,
  PLAN_ROOM_HEADER,
  PlanRequest,
  modelPlanJsonSchema,
  type Plan,
  type PlanError,
} from '../src/contracts';
import type { TokenVerifier } from './auth';
import type { CallCaps } from './caps';
import { PLAN_PROMPT, PROMPT_VERSION } from './prompt';
import type { RoomHosts } from './rooms';
import { UpstreamError, type ModelClient, type ModelReply } from './vertex';

/** One structured log line. Its values are outcomes and counts, never the brief, the plan or a uid. */
export type LogEntry = Record<string, string | number | boolean | null>;
export type Logger = (entry: LogEntry) => void;

export interface PlanDeps {
  verifier: TokenVerifier;
  rooms: RoomHosts;
  caps: CallCaps;
  model: ModelClient;
  /** The model's name, for the log. */
  modelName: string;
  log: Logger;
  /** How long the model has, in milliseconds. */
  timeoutMs: number;
  /** Post-show mode: every call is refused as `capReached` before anything else is checked or read. */
  postShow?: boolean;
  now?: () => number;
}

/** The longest request body read: the brief's limit with room for the JSON around it. */
const MAX_BODY_CHARS = 16_384;
const ROOM_CODE = /^[A-Za-z0-9]{1,32}$/;

class Timeout extends Error {}

/** Rejects when the time is up, whether or not the model client honours the abort signal. */
async function within<T>(ms: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Timeout());
    }, ms);
  });
  try {
    return await Promise.race([work(controller.signal), late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Why the model call failed, for the log: Vertex AI's status and error message, or the message of a
 * call that never got an answer. Both come from the upstream or the network, never from the game.
 */
function upstreamOf(error: unknown): LogEntry {
  if (error instanceof UpstreamError) {
    return { upstreamStatus: error.status, upstreamMessage: error.detail };
  }
  return {
    upstreamStatus: null,
    upstreamMessage: error instanceof Error ? error.message.slice(0, 300) : null,
  };
}

/** What one guarded model endpoint is: its log event, how it reads its body, and what it asks the model. */
interface Endpoint<Req, Out> {
  event: string;
  promptVersion: string;
  parse: (raw: unknown) => Req;
  ask: (request: Req, signal: AbortSignal) => Promise<ModelReply>;
  /** Checks the model's text; null refuses it as `invalid`. */
  check: (text: string, request: Req) => Out | null;
}

/**
 * The gate every model endpoint shares: in post-show mode every call is refused as `capReached`
 * first. Otherwise the caller's sign-in token is checked, then that the caller hosts the room, then
 * the caps are taken, and only then is the model called. Every refusal comes before the model, and
 * a check that cannot be made refuses (fail closed).
 */
export function guarded<Req, Out>(
  deps: PlanDeps,
  endpoint: Endpoint<Req, Out>,
): (c: Context) => Promise<Response> {
  const now = deps.now ?? (() => Date.now());

  return async (c) => {
    const started = now();
    const done = (error: PlanError | null, extra: LogEntry = {}) => {
      deps.log({
        event: endpoint.event,
        outcome: error ?? 'ok',
        latencyMs: now() - started,
        model: deps.modelName,
        promptVersion: endpoint.promptVersion,
        ...extra,
      });
    };
    const refuse = (error: PlanError, extra?: LogEntry) => {
      done(error, extra);
      c.header('Cache-Control', 'no-store');
      return c.json({ error }, PLAN_ERROR_STATUS[error]);
    };

    // After the show the model is off for everyone, so nothing is verified or read from Firestore.
    if (deps.postShow === true) return refuse('capReached', { postShow: true });

    const bearer = /^Bearer (\S+)$/.exec(c.req.header('Authorization') ?? '');
    const uid = bearer?.[1] === undefined ? null : await deps.verifier.verify(bearer[1]);
    if (uid === null) return refuse('unauthorized');

    const room = c.req.header(PLAN_ROOM_HEADER) ?? '';
    if (!ROOM_CODE.test(room)) return refuse('badRequest');
    const text = await c.req.text();
    let request: Req;
    try {
      if (text.length > MAX_BODY_CHARS) throw new Error('too long');
      request = endpoint.parse(JSON.parse(text));
    } catch {
      return refuse('badRequest');
    }

    let host: string | null;
    try {
      host = await deps.rooms.hostOf(room);
    } catch {
      return refuse('unavailable');
    }
    if (host === null || host !== uid) return refuse('notHost');

    let allowed: boolean;
    try {
      allowed = deps.caps.take(room);
    } catch {
      return refuse('unavailable');
    }
    if (!allowed) return refuse('capReached');

    let tokens: LogEntry = {};
    try {
      const reply = await within(deps.timeoutMs, (signal) => endpoint.ask(request, signal));
      tokens = { inputTokens: reply.inputTokens, outputTokens: reply.outputTokens };
      const out = endpoint.check(reply.text, request);
      if (out === null) return refuse('invalid', tokens);
      done(null, tokens);
      c.header('Cache-Control', 'no-store');
      return c.json(out);
    } catch (error) {
      if (error instanceof Timeout) return refuse('timeout', tokens);
      return refuse('unreachable', { ...tokens, ...upstreamOf(error) });
    }
  };
}

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** `POST /api/plan`: the model writes a recovery plan, which comes back labelled as the AI's. */
export function planHandler(deps: PlanDeps): (c: Context) => Promise<Response> {
  const schema = modelPlanJsonSchema();
  return guarded<PlanRequest, Plan>(deps, {
    event: 'plan',
    promptVersion: PROMPT_VERSION,
    parse: (raw) => PlanRequest.parse(raw),
    ask: ({ brief }, signal) => deps.model.generate({ system: PLAN_PROMPT, brief, schema }, signal),
    check: (text) => {
      const parsed = ModelPlan.safeParse(parseJson(text));
      return parsed.success ? { source: 'ai', ...parsed.data } : null;
    },
  });
}
