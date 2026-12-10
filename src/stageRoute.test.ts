import { describe, expect, it } from 'vitest';
import * as headElf from './head-elf';
import type { PlannerRequest } from './head-elf';
import type { Room, RoomService } from './room';
import { pickExplainer, pickPlanner, trackHostRoom } from './stageRoute';

const answer =
  (body: unknown, status = 200) =>
  () =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
const FIREBASE = { apiKey: 'k', authDomain: 'd', projectId: 'p' };

describe('the stage route’s planner', () => {
  it('asks the cloud when the deployment has a cloud project', async () => {
    const planner = await pickPlanner(headElf, answer({ firebase: FIREBASE }));
    expect(planner).not.toBe(headElf.playbookPlanner);
  });

  it.each([
    ['has no cloud project', answer({ firebase: null })],
    ['answers with something that is not its configuration', answer({ firebase: 3 })],
    ['refuses', answer({}, 500)],
    ['cannot be reached', () => Promise.reject(new Error('offline'))],
  ])('uses the built-in playbook when the deployment %s', async (_name, fetch) => {
    expect(await pickPlanner(headElf, fetch)).toBe(headElf.playbookPlanner);
  });
});

describe('the planner’s call to the service', () => {
  const request = { state: {}, brief: 'the brief' } as unknown as PlannerRequest;
  const signal = new AbortController().signal;
  const config = answer({ firebase: FIREBASE });

  /** A fetch that answers the configuration, and records every other call. */
  function recorder() {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === '/api/config') return config();
      calls.push({ url, init });
      return Promise.resolve(new Response(JSON.stringify({ steps: [], narration: 'n' })));
    };
    return { calls, fetch };
  }

  it('sends the host’s ID token and the room code', async () => {
    const { calls, fetch } = recorder();
    const planner = await pickPlanner(headElf, fetch, () =>
      Promise.resolve({ token: 'the-token', roomCode: 'ABCD' }),
    );
    await planner.plan(request, signal);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('/api/plan');
    const headers = calls[0]?.init?.headers as Record<string, string>;
    expect(headers['Authorization']).toBe('Bearer the-token');
    expect(headers['X-Room-Code']).toBe('ABCD');
  });

  it('uses the playbook without calling /api/plan when there is no token', async () => {
    const { calls, fetch } = recorder();
    const playbook = { plan: () => Promise.resolve('from the playbook') };
    const planner = await pickPlanner({ ...headElf, playbookPlanner: playbook }, fetch, () =>
      Promise.resolve(null),
    );
    expect(await planner.plan(request, signal)).toBe('from the playbook');
    expect(calls).toHaveLength(0);
  });
});

describe('the host room’s credentials', () => {
  function fakeRoom(idToken?: () => Promise<string>): Room {
    return { roomId: 'WXYZ', role: 'host', ...(idToken ? { idToken } : {}) } as unknown as Room;
  }
  const serviceOf = (room: Room): RoomService => ({
    create: () => Promise.resolve(room),
    join: () => Promise.resolve(room),
  });

  it('are the signed-in host room’s token and code, once the stage has created the room', async () => {
    const tracked = trackHostRoom(serviceOf(fakeRoom(() => Promise.resolve('tok'))));
    expect(await tracked.credentials()).toBeNull();
    await tracked.service.create();
    expect(await tracked.credentials()).toEqual({ token: 'tok', roomCode: 'WXYZ' });
  });

  it('are absent for a room with no sign-in, the Local room', async () => {
    const tracked = trackHostRoom(serviceOf(fakeRoom()));
    await tracked.service.create();
    expect(await tracked.credentials()).toBeNull();
  });
});

describe('the stage route’s explainer', () => {
  const ask = { disaster: 'blizzard', from: 96, to: 71, fix: 'Dig out the Woodshop' } as const;
  const signal = new AbortController().signal;

  it('posts to /api/explain with the host’s token and room code', async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === '/api/config') return answer({ firebase: FIREBASE })();
      calls.push({ url, init });
      return Promise.resolve(new Response(JSON.stringify({ line: 'x', source: 'ai' })));
    };
    const explain = await pickExplainer(headElf, fetch, () =>
      Promise.resolve({ token: 'the-token', roomCode: 'ABCD' }),
    );
    await explain(ask, signal);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('/api/explain');
    expect(calls[0]?.init?.headers).toMatchObject({
      Authorization: 'Bearer the-token',
      'X-Room-Code': 'ABCD',
    });
  });

  it.each([
    ['there is no cloud project', answer({ firebase: null }), { token: 't', roomCode: 'A' }],
    ['there is no host room', answer({ firebase: FIREBASE }), null],
  ])('says there are no host credentials when %s, and makes no call', async (_n, config, host) => {
    let calls = 0;
    const fetch = (input: RequestInfo | URL) => {
      calls += input === '/api/config' ? 0 : 1;
      return config();
    };
    const explain = await pickExplainer(headElf, fetch, () => Promise.resolve(host));
    await expect(explain(ask, signal)).rejects.toBeInstanceOf(headElf.NoHostCredentials);
    expect(calls).toBe(0);
  });
});
