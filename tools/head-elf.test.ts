// The Head Elf on the real workshop: the model proposes, the engine verifies, and the playbook stands
// in for a plan that fails. These live here because they need the real content, the engine and the
// Head Elf together, and none of them may import the content.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { content } from '../src/content';
import {
  DISASTER_IDS,
  PART_IDS,
  PLAN_BRIEF_MAX_CHARS,
  PlanRequest,
  type Action,
  type Forecast,
  type GameState,
  type Plan,
  type RecoveryAction,
  type Shortfall,
} from '../src/contracts';
import {
  askHeadElf,
  briefTokens,
  type Baseline,
  buildBrief,
  httpPlanner,
  planGain,
  playbookPlanner,
  type Planner,
} from '../src/head-elf';
import {
  apply,
  createGame,
  forecast,
  isRejected,
  planPlaybook,
  step,
  tuningValue,
} from '../src/sim-core';

const DAY = 24 * 60;

/** A running game on December 3, just after the wrapping conveyor jammed. */
function jammed(): GameState {
  let state: GameState = { ...createGame(content, 7), phase: 'running' };
  state = step(state, 2 * DAY).state;
  const action: Action = { type: 'playDisaster', disaster: 'conveyorJam' };
  const result = apply(state, action);
  if (isRejected(result)) throw new Error(`The jam was rejected: ${result.reason}`);
  return result.state;
}

/** A planner that answers with the given plan, labelled as the AI's. */
function answering(plan: unknown): Planner {
  return { plan: () => Promise.resolve(plan) };
}

function asAi(steps: Plan['steps']): Plan {
  return { source: 'ai', steps, narration: 'The Head Elf has a plan.' };
}

/** The playbook's plan for the state and the Readiness it reaches: the brief's baseline. */
function baselineOf(state: GameState): Baseline {
  const { steps } = planPlaybook(state);
  return { steps, readiness: forecast(state).readiness + (planGain(state, steps) ?? 0) };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('askHeadElf', () => {
  it('keeps a good plan, labelled as the AI plan', async () => {
    const state = jammed();
    const good = asAi(planPlaybook(state).steps);
    const answer = await askHeadElf(state, answering(good));
    expect(answer).toEqual({ plan: good, fallback: null });
  });

  it('replaces a weak plan with the playbook', async () => {
    const state = jammed();
    const playbook = planPlaybook(state);
    const weak = asAi(
      (['jingle', 'tinsel', 'holly'] as const).map((teamId) => ({
        action: { type: 'cocoaBreak', teamId },
        reason: 'A rest.',
      })),
    );
    const weakGain = planGain(state, weak.steps);
    const bar = planGain(state, playbook.steps);
    // The weak plan applies cleanly; it only falls short.
    expect(weakGain).not.toBeNull();
    expect(bar).not.toBeNull();
    expect(weakGain ?? 0).toBeLessThan(bar ?? 0);

    const answer = await askHeadElf(state, answering(weak));
    expect(answer).toEqual({ plan: playbook, fallback: 'weak' });
    expect(answer.plan.source).toBe('playbook');
  });

  it("shows the planner the playbook's plan and the Readiness it reaches, to match or beat", async () => {
    const state = jammed();
    const baseline = baselineOf(state);
    let brief = '';
    const planner: Planner = {
      plan: (request) => {
        brief = request.brief;
        return Promise.resolve(asAi(baseline.steps));
      },
    };
    const answer = await askHeadElf(state, planner);
    expect(brief).toContain(JSON.stringify(baseline.steps.map(({ action }) => action)));
    expect(brief).toContain(`takes Readiness to ${String(Math.round(baseline.readiness))}%`);
    // A plan that keeps the baseline's actions wins back exactly as much, so it passes as the AI's.
    expect(answer).toEqual({ plan: asAi(baseline.steps), fallback: null });
  });

  it('still replaces a plan that falls short of the baseline it was shown', async () => {
    const state = jammed();
    const baseline = baselineOf(state);
    // The baseline less its first step: the rest of the playbook's own actions, short of its gain.
    const shorter = asAi([
      ...baseline.steps.slice(1),
      { action: { type: 'cocoaBreak', teamId: 'jingle' }, reason: 'A rest.' },
    ]);
    expect(planGain(state, shorter.steps) ?? Infinity).toBeLessThan(
      baseline.readiness - forecast(state).readiness,
    );
    const answer = await askHeadElf(state, answering(shorter));
    expect(answer.fallback).toBe('weak');
    expect(answer.plan.source).toBe('playbook');
  });

  it('replaces a plan with one action that does not apply', async () => {
    const state = jammed();
    const playbook = planPlaybook(state);
    const bad = { action: { type: 'cocoaBreak', teamId: 'nobody' }, reason: 'Rest.' } as const;
    expect(isRejected(apply(state, bad.action))).toBe(true);
    const plan = asAi([...playbook.steps.slice(0, 2), bad]);

    const answer = await askHeadElf(state, answering(plan));
    expect(answer).toEqual({ plan: playbook, fallback: 'actionRejected' });
  });

  it('replaces an answer that does not match the plan schema', async () => {
    const state = jammed();
    const playbook = planPlaybook(state);
    const empty = asAi([]);
    const showAction = asAi([
      ...playbook.steps.slice(0, 2),
      { action: { type: 'launch' } as never, reason: 'Go.' },
    ]);
    for (const raw of [empty, showAction, 'not a plan', null]) {
      expect(await askHeadElf(state, answering(raw))).toEqual({
        plan: playbook,
        fallback: 'invalid',
      });
    }
  });

  it('replaces a late plan once the content’s time limit passes, and stops the planner', async () => {
    vi.useFakeTimers();
    const state = jammed();
    const limit = (state.content.tuning['planTimeoutSeconds'] ?? NaN) * 1000;
    const playbook = planPlaybook(state);
    let aborted = false;
    const slow: Planner = {
      plan: (_request, signal) =>
        new Promise((resolve) => {
          signal.addEventListener('abort', () => {
            aborted = true;
          });
          setTimeout(() => {
            resolve(asAi(playbook.steps));
          }, limit + 1000);
        }),
    };
    const pending = askHeadElf(state, slow);
    await vi.advanceTimersByTimeAsync(limit - 1);
    expect(aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toEqual({ plan: playbook, fallback: 'timeout' });
    expect(aborted).toBe(true);
  });

  it('falls back to the playbook when the plan cannot be fetched', async () => {
    const state = jammed();
    const playbook = planPlaybook(state);
    const offline = httpPlanner({ fetch: () => Promise.reject(new TypeError('Failed to fetch')) });
    expect(await askHeadElf(state, offline)).toEqual({ plan: playbook, fallback: 'unreachable' });
    const refused = httpPlanner({
      fetch: () => Promise.resolve(new Response('cap reached', { status: 429 })),
    });
    expect(await askHeadElf(state, refused)).toEqual({ plan: playbook, fallback: 'unreachable' });
  });

  it('with the playbook adapter, answers with the playbook and no fallback', async () => {
    const state = jammed();
    const answer = await askHeadElf(state, playbookPlanner);
    expect(answer).toEqual({ plan: planPlaybook(state), fallback: null });
  });
});

describe('httpPlanner', () => {
  it('posts the brief to /api/plan and labels the plan it gets back as the AI plan', async () => {
    const state = jammed();
    const steps = planPlaybook(state).steps;
    const calls: { url: string; init: RequestInit }[] = [];
    const planner = httpPlanner({
      headers: () => Promise.resolve({ Authorization: 'Bearer test-token' }),
      fetch: (url, init = {}) => {
        calls.push({ url: url as string, init });
        const body = JSON.stringify({ source: 'playbook', steps, narration: 'Fixed.' });
        return Promise.resolve(new Response(body, { status: 200 }));
      },
    });
    const answer = await askHeadElf(state, planner);
    expect(answer.fallback).toBeNull();
    expect(answer.plan.source).toBe('ai');

    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call?.url).toBe('/api/plan');
    expect(call?.init.method).toBe('POST');
    expect(call?.init.headers).toMatchObject({ Authorization: 'Bearer test-token' });
    const sent = PlanRequest.parse(JSON.parse(call?.init.body as string));
    expect(sent.brief).toBe(buildBrief(state, forecast(state), baselineOf(state)));
  });

  it('hands back a body that is not JSON as text, so the check fails it', async () => {
    const state = jammed();
    const planner = httpPlanner({
      fetch: () => Promise.resolve(new Response('<html>oops</html>', { status: 200 })),
    });
    expect((await askHeadElf(state, planner)).fallback).toBe('invalid');
  });
});

describe('buildBrief', () => {
  it('gives the same brief for the same state, with the shortfalls and the action schema', () => {
    const state = jammed();
    const f = forecast(state);
    const baseline = baselineOf(state);
    const brief = buildBrief(state, f, baseline);
    expect(buildBrief(structuredClone(state), structuredClone(f), structuredClone(baseline))).toBe(
      brief,
    );
    for (const s of f.shortfalls) if (s.kind === 'station') expect(brief).toContain(s.station);
    expect(brief).toContain('"assignTeam"');
    expect(brief).toContain('"prioritize"');
  });

  it('stays under 1,500 tokens for the worst-case state', () => {
    const base: GameState = { ...createGame(content, 1), phase: 'running' };
    const far = 30 * DAY;
    // Everything the brief lists at once, at its longest: every station down and slowed, every team
    // sick and on a break, every reindeer missing in fog, stock and orders in the millions, a reorder
    // of every part many times over, thousands of audience wishes, and every possible shortfall.
    const worst: GameState = {
      ...base,
      stations: base.stations.map((s) => ({ ...s, offlineUntilMinute: far, speedFactor: 0.111 })),
      teams: base.teams.map((t) => ({
        ...t,
        energy: 0.123,
        outShare: 0.456,
        onBreakUntilMinute: far,
        overtimeUntilMinute: far,
      })),
      reindeer: base.reindeer.map((r) => ({ ...r, status: 'missing' })),
      fogThreat: true,
      inventory: Object.fromEntries(PART_IDS.map((p) => [p, 9_999_999])),
      pendingReorders: Array.from({ length: 500 }, (_, i) => ({
        part: PART_IDS[i % PART_IDS.length] ?? 'wood',
        quantity: 99_999,
        arrivesAtMinute: far,
      })),
      priorityToyId: content.toys[0]?.id ?? null,
      lastDisaster: DISASTER_IDS[0],
      audienceWishes: Array.from({ length: 5000 }, (_, i) => ({
        id: `w${String(i)}`,
        playerId: `p${String(i)}`,
        toyId: content.toys[i % content.toys.length]?.id ?? 'drone',
        cityId: content.cities[0]?.id ?? 'denver',
        stage: 'queued' as const,
        station: null,
        progress: 0,
      })),
    };
    const shortfalls: Shortfall[] = [
      ...worst.stations.map((s) => ({
        kind: 'station' as const,
        station: s.id,
        wishes: 9_999_999,
      })),
      ...PART_IDS.map((part) => ({ kind: 'part' as const, part, wishes: 9_999_999 })),
      ...worst.reindeer.map((r) => ({
        kind: 'reindeer' as const,
        reindeerId: r.id,
        wishes: 9_999_999,
      })),
    ];
    const f: Forecast = { readiness: 0, shortfalls };
    // The longest baseline: five copies of the longest action the engine accepts. The baseline is
    // the playbook's plan, which applies cleanly, so a reorder is at most `reorderMaxQuantity`.
    const actions: RecoveryAction[] = [
      ...content.teams.flatMap((t) => [
        ...content.stations.map((s) => ({
          type: 'assignTeam' as const,
          teamId: t.id,
          station: s.id,
        })),
        { type: 'cocoaBreak' as const, teamId: t.id },
        { type: 'overtime' as const, teamId: t.id },
      ]),
      ...PART_IDS.map((part) => ({
        type: 'reorder' as const,
        part,
        quantity: tuningValue(content, 'reorderMaxQuantity'),
      })),
      ...content.reindeer.map((r) => ({ type: 'searchParty' as const, reindeerId: r.id })),
      ...content.toys.map((toy) => ({ type: 'prioritize' as const, toyId: toy.id })),
      ...content.stations.map((st) => ({ type: 'repair' as const, station: st.id })),
    ];
    const longest = actions.reduce((a, b) =>
      JSON.stringify(b).length > JSON.stringify(a).length ? b : a,
    );
    const baseline: Baseline = {
      steps: Array.from({ length: 5 }, () => ({ action: longest, reason: 'Fix.' })),
      readiness: 100,
    };

    const brief = buildBrief(worst, f, baseline);
    expect(briefTokens(brief)).toBeLessThan(1500);
    expect(brief.length).toBeLessThan(PLAN_BRIEF_MAX_CHARS);
    expect(PlanRequest.safeParse({ brief }).success).toBe(true);
  });
});
