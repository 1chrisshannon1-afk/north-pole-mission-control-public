import type { AccessToken } from './google';

export interface ModelRequest {
  system: string;
  brief: string;
  /** The JSON Schema the answer is constrained to. */
  schema: Record<string, unknown>;
}

export interface ModelReply {
  /** The model's answer, unchecked. */
  text: string;
  inputTokens: number | null;
  outputTokens: number | null;
}

/** The port to the model. The tests use a fake; the real adapter is Vertex AI. */
export interface ModelClient {
  generate(request: ModelRequest, signal: AbortSignal): Promise<ModelReply>;
}

/** The longest upstream error message kept for the log. */
const DETAIL_LIMIT = 300;

/**
 * Vertex AI refused the call. `status` is its HTTP status and `detail` the `error.message` of its
 * JSON answer (null when it sent none), cut short. Only the upstream's own words: never the request.
 */
export class UpstreamError extends Error {
  constructor(
    readonly status: number,
    readonly detail: string | null,
  ) {
    super(`Vertex AI answered ${String(status)}.`);
    this.name = 'UpstreamError';
  }
}

async function refusal(response: Response): Promise<UpstreamError> {
  let detail: string | null = null;
  try {
    const body = (await response.json()) as { error?: { message?: unknown } };
    const message = body.error?.message;
    if (typeof message === 'string') detail = message.slice(0, DETAIL_LIMIT);
  } catch {
    // Not JSON (an HTML error page, an empty body): the status alone is what there is to report.
  }
  return new UpstreamError(response.status, detail);
}

export interface VertexOptions {
  projectId: string;
  location: string;
  model: string;
  accessToken: AccessToken;
  fetch?: typeof globalThis.fetch;
}

interface GenerateResponse {
  candidates?: { content?: { parts?: { text?: unknown }[] } }[];
  usageMetadata?: {
    promptTokenCount?: unknown;
    candidatesTokenCount?: unknown;
    thoughtsTokenCount?: unknown;
  };
}

const count = (n: unknown): number | null => (typeof n === 'number' ? n : null);

/**
 * Vertex AI's `generateContent`, called as the service's own identity (no API key). The answer is
 * constrained to the request's JSON Schema, at temperature 0.4, with the model's own thinking off so
 * it answers inside the call's time limit. Output tokens include any thinking tokens, which are billed.
 */
export function vertexClient(options: VertexOptions): ModelClient {
  const send = options.fetch ?? ((input, init) => globalThis.fetch(input, init));
  const { projectId, location, model } = options;
  const host =
    location === 'global' ? 'aiplatform.googleapis.com' : `${location}-aiplatform.googleapis.com`;
  const url = `https://${host}/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:generateContent`;
  return {
    async generate({ system, brief, schema }, signal) {
      const response = await send(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await options.accessToken()}`,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: brief }] }],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 1024,
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
        signal,
      });
      if (!response.ok) throw await refusal(response);
      const body = (await response.json()) as GenerateResponse;
      const text = body.candidates?.[0]?.content?.parts?.[0]?.text;
      const usage = body.usageMetadata;
      const output = count(usage?.candidatesTokenCount);
      const thinking = count(usage?.thoughtsTokenCount) ?? 0;
      return {
        text: typeof text === 'string' ? text : '',
        inputTokens: count(usage?.promptTokenCount),
        outputTokens: output === null ? null : output + thinking,
      };
    },
  };
}
