import { describe, expect, it } from 'vitest';
import { PublicSnapshot, SNAPSHOT_VERSION, type PhoneAlert } from '../contracts';
import { createAlertTracker } from './alerts';

type Stage = PublicSnapshot['wishes'][number]['stage'];

const snapshot = (...wishes: [id: string, player: string, stage: Stage][]): PublicSnapshot => ({
  version: SNAPSHOT_VERSION,
  phase: 'running',
  date: 3,
  readiness: 50,
  ghost: 50,
  lastDisaster: null,
  wishes: wishes.map(([id, playerId, stage]) => ({
    id,
    playerId,
    toyId: 'drone',
    cityId: 'denver',
    stage,
    progress: stage === 'building' ? 0.5 : stage === 'queued' ? 0 : 1,
  })),
  playerCount: 2,
  leaderboard: [],
});

const wrapped = (wishId: string): PhoneAlert => ({ kind: 'wrapped', wishId });
const delivered = (wishId: string): PhoneAlert => ({ kind: 'delivered', wishId });

describe('the alert tracker', () => {
  it('fires nothing while a wish is still queued or building', () => {
    const tracker = createAlertTracker();
    expect(tracker.observe(snapshot(['w1', 'me', 'queued']), 'me')).toEqual([]);
    expect(tracker.observe(snapshot(['w1', 'me', 'building']), 'me')).toEqual([]);
  });

  it('fires "wrapped" once when a wish becomes wrapped, however many snapshots repeat it', () => {
    const tracker = createAlertTracker();
    tracker.observe(snapshot(['w1', 'me', 'building']), 'me');
    expect(tracker.observe(snapshot(['w1', 'me', 'wrapped']), 'me')).toEqual([wrapped('w1')]);
    for (let i = 0; i < 5; i += 1) {
      expect(tracker.observe(snapshot(['w1', 'me', 'wrapped']), 'me')).toEqual([]);
    }
  });

  it('fires "delivered" once, after "wrapped" once: two alerts for the wish in all', () => {
    const tracker = createAlertTracker();
    const all: PhoneAlert[] = [];
    for (const stage of [
      'queued',
      'building',
      'wrapped',
      'wrapped',
      'delivered',
      'delivered',
    ] as const) {
      all.push(...tracker.observe(snapshot(['w1', 'me', stage]), 'me'));
    }
    expect(all).toEqual([wrapped('w1'), delivered('w1')]);
  });

  it('gives only "delivered" to a wish first seen delivered', () => {
    const tracker = createAlertTracker();
    expect(tracker.observe(snapshot(['w1', 'me', 'delivered']), 'me')).toEqual([delivered('w1')]);
    expect(tracker.observe(snapshot(['w1', 'me', 'wrapped']), 'me')).toEqual([]);
  });

  it('does not fire again when a rewind sends the wish back and it moves on again', () => {
    const tracker = createAlertTracker();
    const all: PhoneAlert[] = [];
    for (const stage of [
      'wrapped',
      'building',
      'wrapped',
      'delivered',
      'wrapped',
      'delivered',
    ] as const) {
      all.push(...tracker.observe(snapshot(['w1', 'me', stage]), 'me'));
    }
    expect(all).toEqual([wrapped('w1'), delivered('w1')]);
  });

  it('tracks each wish on its own, and only this phone’s wishes', () => {
    const tracker = createAlertTracker();
    const first = tracker.observe(
      snapshot(['w1', 'me', 'wrapped'], ['w2', 'them', 'wrapped'], ['w3', 'me', 'building']),
      'me',
    );
    expect(first).toEqual([wrapped('w1')]);
    const second = tracker.observe(
      snapshot(['w1', 'me', 'wrapped'], ['w2', 'them', 'delivered'], ['w3', 'me', 'wrapped']),
      'me',
    );
    expect(second).toEqual([wrapped('w3')]);
  });

  it('stays quiet after a reload that hands back what was given', () => {
    const before = createAlertTracker();
    before.observe(snapshot(['w1', 'me', 'wrapped']), 'me');
    const after = createAlertTracker(JSON.parse(JSON.stringify(before.given())) as string[]);
    expect(after.observe(snapshot(['w1', 'me', 'wrapped']), 'me')).toEqual([]);
    expect(after.observe(snapshot(['w1', 'me', 'delivered']), 'me')).toEqual([delivered('w1')]);
  });
});
