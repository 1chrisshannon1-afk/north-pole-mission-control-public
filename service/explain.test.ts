import { describe, expect, it } from 'vitest';
import { EXPLAIN_LINE_MAX, EXPLAIN_PATH, Explanation, PLAN_ROOM_HEADER } from '../src/contracts';
import type { TokenVerifier } from './auth';
import { memoryCaps } from './caps';
import { createApp } from './index';
import type { LogEntry, PlanDeps } from './plan';
import type { ModelClient, ModelReply, ModelRequest } from './vertex';

const verifier: TokenVerifier = {
  verify: (token) => Promise.resolve(token === 'host-token' ? 'host-uid' : null),
};
const rooms = { hostOf: (room: string) => Promise.resolve(room === 'ABCD' ? 'host-uid' : null) };
const body = { disaster: 'blizzard', from: 96, to: 71, fix: 'Dig out the Woodshop' };
const answer = (line: string): ModelReply => ({
  text: JSON.stringify({ line }),
  inputTokens: 300,
  outputTokens: 40,
});

function rig(
  overrides: Partial<PlanDeps> = {},
  reply: () => Promise<ModelReply> = () =>
    Promise.resolve(answer('Snow! Digging out the Woodshop gets the toys moving.')),
) {
  const calls: ModelRequest[] = [];
  const logs: LogEntry[] = [];
  const model: ModelClient = {
    generate: (request) => {
      calls.push(request);
      return reply();
    },
  };
  const deps: PlanDeps = {
    verifier,
    rooms,
    caps: memoryCaps({ perRoom: 2, perDay: 100, now: () => 0 }),
    model,
    modelName: 'test-model',
    log: (entry) => logs.push(entry),
    timeoutMs: 3500,
    ...overrides,
  };
  const app = createApp({ siteDir: '.', config: { firebase: null, sourceUrl: null }, plan: deps });
  const post = (init: { token?: string | null; room?: string; body?: unknown } = {}) => {
    const { token = 'host-token', room = 'ABCD', body: payload = body } = init;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      [PLAN_ROOM_HEADER]: room,
    };
    if (token !== null) headers['Authorization'] = `Bearer ${token}`;
    return Promise.resolve(
      app.request(EXPLAIN_PATH, { method: 'POST', headers, body: JSON.stringify(payload) }),
    );
  };
  return { calls, logs, post };
}

describe('POST /api/explain', () => {
  it('gives the model the disaster’s display name, not its id, when the stage sends one', async () => {
    const r = rig();
    await r.post({ body: { ...body, disaster: 'ovenBreaks', name: 'Cookie oven breaks' } });
    expect(r.calls[0]?.brief).toContain('Cookie oven breaks');
    expect(r.calls[0]?.brief).not.toContain('ovenBreaks');
  });

  it('returns the model line, labelled as the AI, and sends the disaster, cost and fix', async () => {
    const r = rig();
    const res = await r.post();
    expect(res.status).toBe(200);
    expect(Explanation.parse(await res.json()).source).toBe('ai');
    expect(r.calls).toHaveLength(1);
    expect(r.calls[0]?.brief).toContain('blizzard');
    expect(r.calls[0]?.brief).toContain('96');
    expect(r.calls[0]?.brief).toContain('Dig out the Woodshop');
    expect(r.logs[0]).toMatchObject({ event: 'explain', outcome: 'ok' });
  });

  it('has the plan endpoint gate: sign-in, host, caps and post-show, all before the model', async () => {
    const r = rig();
    expect((await r.post({ token: null })).status).toBe(401);
    expect((await r.post({ room: 'ZZZZ' })).status).toBe(403);
    expect((await r.post({ body: { disaster: 'nope' } })).status).toBe(400);
    expect(r.calls).toHaveLength(0);
    await r.post();
    await r.post();
    expect((await r.post()).status).toBe(429);
    expect(r.calls).toHaveLength(2);
    const off = rig({ postShow: true });
    expect((await off.post()).status).toBe(429);
    expect(off.calls).toHaveLength(0);
  });

  it('refuses a line that is too long, has a line break, or is not the schema', async () => {
    for (const text of [
      JSON.stringify({ line: 'x'.repeat(EXPLAIN_LINE_MAX + 1) }),
      JSON.stringify({ line: 'one\ntwo' }),
      JSON.stringify({ line: '   ' }),
      JSON.stringify({ line: 'ok', extra: 1 }),
      'not json',
    ]) {
      const res = await rig({}, () => Promise.resolve({ ...answer('x'), text })).post();
      expect(res.status).toBe(502);
    }
  });

  it('answers timeout and unreachable like the plan endpoint', async () => {
    const slow = await rig(
      { timeoutMs: 20 },
      () => new Promise<ModelReply>(() => undefined),
    ).post();
    expect(slow.status).toBe(504);
    const down = await rig({}, () => Promise.reject(new Error('boom'))).post();
    expect(down.status).toBe(502);
  });

  it('answers 503 when no cloud project is configured', async () => {
    const app = createApp({ siteDir: '.', config: { firebase: null, sourceUrl: null } });
    const res = await app.request(EXPLAIN_PATH, { method: 'POST' });
    expect(res.status).toBe(503);
  });
});
