import { describe, expect, it } from 'vitest';
import { content } from '../../content';
import type { GameState } from '../../contracts';
import type { Planner } from '../../head-elf';
import { apply, createGame, isRejected, planPlaybook, step } from '../../sim-core';
import { auditedAsk, auditedExplainer, auditReport, createAuditLog, recordAccepted } from './audit';

const DAY = 24 * 60;

/** A show three days in, with one wish from a player and the conveyor jammed. */
function show(): GameState {
  let state: GameState = step({ ...createGame(content, 7), phase: 'running' }, 2 * DAY).state;
  for (const action of [
    { type: 'addWish', playerId: 'p1', toyId: 'drone', cityId: 'denver' },
    { type: 'playDisaster', disaster: 'conveyorJam' },
  ] as const) {
    const result = apply(state, action);
    if (isRejected(result)) throw new Error(result.reason);
    state = result.state;
  }
  return state;
}

let tick = 0;
const now = () => (tick += 250);

describe('the audit', () => {
  it('writes down what was sent to the AI, what it answered, how long it took and what the game chose', async () => {
    const state = show();
    const { steps, narration } = planPlaybook(state);
    const reply = { source: 'ai' as const, steps, narration: `AI says: ${narration}` };
    const planner: Planner = { plan: () => Promise.resolve(reply) };
    const log = createAuditLog();
    const answer = await auditedAsk(log, state, planner, now);
    const [call] = log.entries;
    expect(call?.kind).toBe('plan');
    if (call?.kind !== 'plan') return;
    expect(call.brief).toContain('You are the Head Elf');
    expect(call.raw).toEqual(reply);
    expect(call.ms).toBe(250);
    expect(call.aiReadiness).not.toBeNull();
    expect(call.playbook?.steps.length).toBeGreaterThan(0);
    expect(call.answer).toEqual(answer);
    expect(answer.plan.source).toBe('ai');
  });

  it('writes down a request that failed, and that the rule book stood in', async () => {
    const state = show();
    const log = createAuditLog();
    const down: Planner = { plan: () => Promise.reject(new Error('the service is down')) };
    const answer = await auditedAsk(log, state, down, now);
    expect(answer.fallback).toBe('unreachable');
    expect(log.entries[0]).toMatchObject({ kind: 'plan', error: 'the service is down' });
  });

  it('sets wishes, disasters and every AI exchange on one plain page', async () => {
    const state = show();
    const log = createAuditLog();
    const { steps, narration } = planPlaybook(state);
    await auditedAsk(
      log,
      state,
      { plan: () => Promise.resolve({ source: 'ai', steps, narration }) },
      now,
    );
    const explain = auditedExplainer(
      log,
      () =>
        Promise.resolve({
          source: 'ai',
          line: 'The conveyor jammed; unjam it and the gifts roll again.',
        }),
      () => state,
      now,
    );
    await explain(
      {
        disaster: 'conveyorJam',
        name: 'Conveyor jam',
        from: 96,
        to: 80,
        fix: 'Unjam the conveyor',
      },
      new AbortController().signal,
    );
    recordAccepted(
      log,
      { ...state, round: null },
      [steps[0]?.action].filter((a) => a !== undefined),
    );
    const page = auditReport({
      log,
      state,
      players: [{ uid: 'p1', elfName: 'Tinsel Socks' }],
      ending: null,
      now: new Date(0),
    });
    expect(page).toContain('Tinsel Socks');
    expect(page).toContain('Drone');
    expect(page).toContain('Denver');
    expect(page).toContain('Exactly what was sent to the AI');
    expect(page).toContain('You are the Head Elf');
    expect(page).toContain('The AI’s plan was used');
    expect(page).toContain('The conveyor jammed; unjam it and the gifts roll again.');
    expect(page).toContain('Shown, badged AI');
    expect(page).toContain(`Game seed ${String(state.seed)}`);
    expect(page).toContain('youtube.com/playlist?list=');
    // Text from the game or the AI is escaped: the page cannot be broken by what it quotes.
    expect(page).not.toContain('<script');
  });
});
