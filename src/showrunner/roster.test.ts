import { describe, expect, it } from 'vitest';
import type { Command, PlayerRecord } from '../contracts';
import { startHost } from './host';
import { createShow } from './show';
import { fakeClock, memoryStorage, workshop } from './testing';
import { ROSTER_KEY } from './checkpoint';

const elf: PlayerRecord = { uid: 'sparkle-pockets-0000000', elfName: 'Sparkle Pockets' };
const KEY = 'remote-key';

/** The stage's own wiring: a host on the storage, a show on the host, joins kept with the save. */
function stage(storage: ReturnType<typeof memoryStorage>, clock = fakeClock()) {
  const host = startHost({ content: workshop, seed: 1, storage, clock, phase: 'running' });
  const show = createShow({
    store: host.store,
    shadow: host.shadow,
    clock,
    remoteKey: KEY,
    roster: host.roster,
    // The Head Elf's plan, approved on the stage, is actions on the store.
    delegate: (command) => {
      if (command.type === 'approvePlan') {
        host.store.dispatch({ type: 'reorder', part: 'wood', quantity: 5 });
      }
    },
  });
  const join = (player: PlayerRecord): void => {
    show.join(player);
    host.remember(player);
  };
  return { host, show, clock, join };
}

const help = (roundId: string, taps: number): Command => ({
  id: `help-${roundId}-${String(taps)}`,
  uid: elf.uid,
  ts: 0,
  type: 'helpFix',
  payload: { roundId, taps },
});

describe('the finale keeps the players who played the show', () => {
  it('says 1 elf and names the player as Top Helper, in the ending and on the phones, from lobby to finale', () => {
    const storage = memoryStorage();
    const lobby = startHost({ content: workshop, seed: 1, storage, clock: fakeClock() });
    lobby.stop();
    const { host, show, clock, join } = stage(storage);
    const remote = (type: 'start' | 'approvePlan' | 'jumpToChristmasEve' | 'launch') =>
      show.handle({ id: type, uid: 'stage', ts: 0, key: KEY, type, payload: {} });
    join(elf);
    show.handle({
      id: 'wish',
      uid: elf.uid,
      ts: 0,
      type: 'makeWish',
      payload: { toyId: 'train', cityId: 'oslo' },
    });
    // A round the room fixes with 23 taps (20 at most in one command).
    show.queueDisaster('blizzard');
    clock.advance(21_000);
    const round = host.store.getState().round;
    show.handle(help(round?.id ?? '', 20));
    show.handle(help(round?.id ?? '', 3));
    expect(host.store.getState().roundHistory.at(-1)?.outcome).toBe('fixedByRoom');
    // The Head Elf's plan is approved, then Christmas Eve, the launch and the flight.
    expect(remote('approvePlan').status).toBe('delegated');
    expect(remote('jumpToChristmasEve').status).toBe('applied');
    expect(remote('launch').status).toBe('applied');
    clock.advance(60_000);
    const snapshot = show.snapshot();
    expect(snapshot.phase).toBe('finale');
    expect(snapshot.playerCount).toBe(1);
    expect(snapshot.leaderboard).toEqual([
      expect.objectContaining({ elfName: 'Sparkle Pockets', helps: 20 }),
    ]);
    expect(show.ending()).toMatchObject({ elves: 1, wishes: 1 });
    expect(show.ending()?.leaderboard).toEqual(snapshot.leaderboard);
  });
});

describe('a stage that is rebuilt from its save keeps the elves who joined', () => {
  it('counts the elf and the Top Helper in the finale of a restored game, as the straight run does', () => {
    const storage = memoryStorage();
    const first = stage(storage);
    first.join(elf);
    first.show.handle({
      id: 'wish',
      uid: elf.uid,
      ts: 0,
      type: 'makeWish',
      payload: { toyId: 'train', cityId: 'oslo' },
    });
    first.show.queueDisaster('blizzard');
    first.clock.advance(21_000);
    const round = first.host.store.getState().round;
    expect(round?.id).toBeDefined();
    first.show.handle(help(round?.id ?? '', 20));
    expect(first.host.store.getState().roundHistory.at(-1)?.outcome).toBe('fixedByRoom');
    first.clock.advance(1000);
    first.show.stop();
    first.host.stop();

    // The page is reloaded: a new host restores the save, a new show is built on it.
    const second = stage(storage);
    expect(second.host.began.kind).toBe('restored');
    expect(second.show.snapshot().playerCount).toBe(1);
    second.show.handle({
      id: 'e',
      uid: 'stage',
      ts: 0,
      key: KEY,
      type: 'jumpToChristmasEve',
      payload: {},
    });
    second.show.handle({ id: 'l', uid: 'stage', ts: 0, key: KEY, type: 'launch', payload: {} });
    second.clock.advance(60_000);
    const ending = second.show.ending();
    expect(ending?.elves).toBe(1);
    expect(ending?.wishes).toBe(1);
    expect(ending?.leaderboard).toEqual([
      expect.objectContaining({ elfName: 'Sparkle Pockets', helps: 20 }),
    ]);
  });

  it('starts a new game with nobody, and forgets the roster of the game it replaces', () => {
    const storage = memoryStorage();
    storage.setItem(ROSTER_KEY, JSON.stringify([elf]));
    const fresh = stage(storage);
    expect(fresh.host.began.kind).toBe('new');
    expect(fresh.show.snapshot().playerCount).toBe(0);
    expect(storage.getItem(ROSTER_KEY)).toBeNull();
  });

  it('keeps one record per elf, and ignores a roster it cannot read', () => {
    const storage = memoryStorage();
    const first = stage(storage);
    first.join(elf);
    first.join({ ...elf, elfName: 'Sparkle P' });
    expect(JSON.parse(storage.getItem(ROSTER_KEY) ?? '[]')).toHaveLength(1);
    first.clock.advance(1000);
    first.show.stop();
    first.host.stop();
    storage.setItem(ROSTER_KEY, '{not json');
    expect(stage(storage).show.snapshot().playerCount).toBe(0);
  });
});
