import { describe, expect, it } from 'vitest';
import { ModelPlan, PLAN_ROOM_HEADER, Plan, PlanErrorBody } from '../src/contracts';
import type { TokenVerifier } from './auth';
import { memoryCaps, type CallCaps } from './caps';
import { createApp } from './index';
import type { LogEntry, PlanDeps } from './plan';
import { PROMPT_VERSION } from './prompt';
import { UpstreamError, type ModelClient, type ModelReply, type ModelRequest } from './vertex';

const BRIEF = 'SECRET-BRIEF paintShop is slow; wood is short.';
const step = { action: { type: 'cocoaBreak', teamId: 'tinsel' }, reason: 'SECRET-REASON rest.' };
const written: ModelPlan = {
  steps: [step, step, step],
  narration: 'SECRET-NARRATION Three moves.',
} as ModelPlan;

const verifier: TokenVerifier = {
  verify: (token) =>
    Promise.resolve(
      token === 'host-token' ? 'host-uid' : token === 'guest-token' ? 'guest-uid' : null,
    ),
};
const rooms = { hostOf: (room: string) => Promise.resolve(room === 'ABCD' ? 'host-uid' : null) };

const reply = (text: string): ModelReply => ({ text, inputTokens: 900, outputTokens: 150 });

interface Rig {
  calls: ModelRequest[];
  logs: LogEntry[];
  post: (init?: {
    token?: string | null;
    room?: string | null;
    body?: string;
  }) => Promise<Response>;
}

function rig(overrides: Partial<PlanDeps> & { answer?: () => Promise<ModelReply> } = {}): Rig {
  const calls: ModelRequest[] = [];
  const logs: LogEntry[] = [];
  const { answer, ...rest } = overrides;
  const model: ModelClient = {
    generate: (request) => {
      calls.push(request);
      return (answer ?? (() => Promise.resolve(reply(JSON.stringify(written)))))();
    },
  };
  const deps: PlanDeps = {
    verifier,
    rooms,
    caps: memoryCaps({ perRoom: 3, perDay: 100, now: () => 0 }),
    model,
    modelName: 'test-model',
    log: (entry) => logs.push(entry),
    timeoutMs: 3500,
    ...rest,
  };
  const app = createApp({ siteDir: '.', config: { firebase: null, sourceUrl: null }, plan: deps });
  return {
    calls,
    logs,
    post: ({
      token = 'host-token',
      room = 'ABCD',
      body = JSON.stringify({ brief: BRIEF }),
    } = {}) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token !== null) headers['Authorization'] = `Bearer ${token}`;
      if (room !== null) headers[PLAN_ROOM_HEADER] = room;
      return Promise.resolve(app.request('/api/plan', { method: 'POST', headers, body }));
    },
  };
}

async function errorOf(res: Response) {
  return PlanErrorBody.parse(await res.json()).error;
}

describe('POST /api/plan', () => {
  it('returns a schema-valid plan, labelled as the AI, for the room host', async () => {
    const { post, calls } = rig();
    const res = await post();
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const plan = Plan.parse(await res.json());
    expect(plan.source).toBe('ai');
    expect(plan.steps).toHaveLength(3);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.brief).toBe(BRIEF);
    expect(JSON.stringify(calls[0]?.schema)).toContain('"assignTeam"');
  });

  it('refuses a model answer that is not JSON, and one that does not match the schema', async () => {
    for (const text of [
      'not json',
      '{"steps":[],"narration":"x"}',
      JSON.stringify({ ...written, source: 'ai' }),
    ]) {
      const res = await rig({ answer: () => Promise.resolve(reply(text)) }).post();
      expect(res.status).toBe(502);
      expect(await errorOf(res)).toBe('invalid');
    }
  });

  it('refuses a model answer that names an action only the showrunner may take', async () => {
    const bad = { ...written, steps: [step, step, { action: { type: 'launch' }, reason: 'go' }] };
    const res = await rig({ answer: () => Promise.resolve(reply(JSON.stringify(bad))) }).post();
    expect(await errorOf(res)).toBe('invalid');
  });

  it('answers timeout when the model takes longer than the limit, even if it ignores the abort', async () => {
    const res = await rig({
      timeoutMs: 20,
      answer: () => new Promise<ModelReply>(() => undefined),
    }).post();
    expect(res.status).toBe(504);
    expect(await errorOf(res)).toBe('timeout');
  });

  it('answers unreachable when the model call fails', async () => {
    const res = await rig({ answer: () => Promise.reject(new Error('boom')) }).post();
    expect(res.status).toBe(502);
    expect(await errorOf(res)).toBe('unreachable');
  });

  it('logs the upstream status and error message of an unreachable model, and no game contents', async () => {
    const r = rig({
      answer: () => Promise.reject(new UpstreamError(404, 'Publisher model was not found.')),
    });
    await r.post();
    expect(r.logs).toHaveLength(1);
    expect(r.logs[0]).toMatchObject({
      outcome: 'unreachable',
      upstreamStatus: 404,
      upstreamMessage: 'Publisher model was not found.',
    });
    expect(JSON.stringify(r.logs)).not.toContain('SECRET');
  });

  it('logs the message of a call that failed before any answer, with no status', async () => {
    const r = rig({ answer: () => Promise.reject(new TypeError('fetch failed')) });
    await r.post();
    expect(r.logs[0]).toMatchObject({
      outcome: 'unreachable',
      upstreamStatus: null,
      upstreamMessage: 'fetch failed',
    });
  });

  it('refuses a caller who is not the room host, without calling the model', async () => {
    const { post, calls } = rig();
    const res = await post({ token: 'guest-token' });
    expect(res.status).toBe(403);
    expect(await errorOf(res)).toBe('notHost');
    expect((await post({ room: 'ZZZZ' })).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('refuses a missing, malformed or unknown sign-in token', async () => {
    const { post, calls } = rig();
    for (const token of [null, 'forged', '']) {
      const res = await post({ token });
      expect(res.status).toBe(401);
      expect(await errorOf(res)).toBe('unauthorized');
    }
    expect(calls).toHaveLength(0);
  });

  it('refuses a request with no room, a room that is not a code, or a bad body', async () => {
    const { post, calls } = rig();
    for (const init of [
      { room: null },
      { room: '../x' },
      { body: 'not json' },
      { body: JSON.stringify({ brief: '' }) },
      { body: JSON.stringify({ brief: BRIEF, extra: 1 }) },
      { body: JSON.stringify({ brief: 'x'.repeat(20_000) }) },
    ]) {
      const res = await post(init);
      expect(res.status).toBe(400);
      expect(await errorOf(res)).toBe('badRequest');
    }
    expect(calls).toHaveLength(0);
  });

  it('stops at the per-room cap, and the refused call does not reach the model', async () => {
    const { post, calls } = rig();
    for (let i = 0; i < 3; i += 1) expect((await post()).status).toBe(200);
    const res = await post();
    expect(res.status).toBe(429);
    expect(await errorOf(res)).toBe('capReached');
    expect(calls).toHaveLength(3);
  });

  it('stops at the per-day cap across rooms, and a new day starts the count again', async () => {
    let clock = 0;
    const caps = memoryCaps({ perRoom: 10, perDay: 2, now: () => clock });
    const { post } = rig({ caps, rooms: { hostOf: () => Promise.resolve('host-uid') } });
    expect((await post({ room: 'AAAA' })).status).toBe(200);
    expect((await post({ room: 'BBBB' })).status).toBe(200);
    expect((await post({ room: 'CCCC' })).status).toBe(429);
    clock += 24 * 60 * 60 * 1000;
    expect((await post({ room: 'CCCC' })).status).toBe(200);
  });

  it('fails closed when a cap, the room lookup or the caps themselves cannot be checked', async () => {
    const broken: CallCaps = {
      take: () => {
        throw new Error('no counter');
      },
    };
    const a = rig({ caps: broken });
    expect((await a.post()).status).toBe(503);
    const b = rig({ rooms: { hostOf: () => Promise.reject(new Error('firestore down')) } });
    expect((await b.post()).status).toBe(503);
    const c = rig({ caps: memoryCaps({ perRoom: 0, perDay: 100, now: () => 0 }) });
    expect((await c.post()).status).toBe(429);
    for (const r of [a, b, c]) expect(r.calls).toHaveLength(0);
  });

  it('logs the outcome, latency, model, prompt version and tokens, and never the game', async () => {
    const ok = rig();
    await ok.post();
    await ok.post({ token: 'guest-token' });
    await rig({ answer: () => Promise.resolve(reply('SECRET-TEXT not json')) }).post();
    expect(ok.logs[0]).toMatchObject({
      event: 'plan',
      outcome: 'ok',
      model: 'test-model',
      promptVersion: PROMPT_VERSION,
      inputTokens: 900,
      outputTokens: 150,
    });
    expect(ok.logs[1]).toMatchObject({ outcome: 'notHost' });
    const all = JSON.stringify(ok.logs);
    for (const secret of ['SECRET', 'host-uid', 'guest-uid', 'host-token', 'ABCD']) {
      expect(all).not.toContain(secret);
    }
  });

  it('never logs the brief or the model answer on a refusal either', async () => {
    const r = rig({ answer: () => Promise.resolve(reply('SECRET-TEXT not json')) });
    await r.post();
    expect(JSON.stringify(r.logs)).not.toContain('SECRET');
  });

  it('in post-show mode answers 429 capReached to every call, and never reaches the model', async () => {
    const r = rig({ postShow: true });
    const res = await r.post();
    expect(res.status).toBe(429);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await errorOf(res)).toBe('capReached');
    expect(r.calls).toHaveLength(0);
    expect(r.logs).toHaveLength(1);
    expect(r.logs[0]).toMatchObject({ event: 'plan', outcome: 'capReached', postShow: true });
  });

  it('in post-show mode answers the cap even to a caller with no token, a bad room or a bad body', async () => {
    const r = rig({ postShow: true });
    for (const init of [{ token: null }, { room: null }, { body: 'not json' }]) {
      expect(await errorOf(await r.post(init))).toBe('capReached');
    }
    expect(r.calls).toHaveLength(0);
  });

  it('with the post-show switch off or absent, plans as usual', async () => {
    for (const postShow of [false, undefined]) {
      const r = rig(postShow === undefined ? {} : { postShow });
      expect((await r.post()).status).toBe(200);
      expect(r.calls).toHaveLength(1);
    }
  });

  it('answers 503 unavailable when the service has no cloud project', async () => {
    const res = await createApp({
      siteDir: '.',
      config: { firebase: null, sourceUrl: null },
    }).request('/api/plan', {
      method: 'POST',
    });
    expect(res.status).toBe(503);
    expect(await errorOf(res)).toBe('unavailable');
  });
});
