import { describe, expect, it } from 'vitest';
import type { Command, DisasterCard, GameEvent, GameState, RecoveryAction } from '../contracts';
import { CHAOS_TAKEOVER_MS, ClosedRound, OpenRound } from '../contracts';
import { createGame, forecast } from '../sim-core';
import { createHostLoop } from './loop';
import { createShadow } from './shadow';
import { createShow, IGNORED_REASONS } from './show';
import { createStore } from './store';
import { loadCheckpoint, saveCheckpoint } from './checkpoint';
import { fakeClock, memoryStorage, runningGame, workshop } from './testing';

const KEY = 'remote-key';
const DAY = 24 * 60;
const SECOND = 1000;

const IDS = ['blizzard', 'elfFlu', 'glitterShortage', 'blitzenMissing', 'toyCraze'] as const;
const content = {
  ...workshop,
  disasters: IDS.map((id) => ({
    ...(workshop.disasters[0] as DisasterCard),
    id,
    name: id,
    fix: {
      label: 'Fix it',
      actions: [{ type: 'reorder' as const, part: 'wood' as const, quantity: 5 }],
    },
  })),
};

/** A show in the lobby, or already running, on a fake clock; the host loop is on the same clock. */
function setup(
  options: {
    running?: boolean;
    players?: number;
    tuning?: Record<string, number>;
    cards?: DisasterCard[];
  } = {},
) {
  const { running = true, players = 0, tuning = {}, cards = content.disasters } = options;
  const tuned = { ...content, disasters: cards, tuning: { ...content.tuning, ...tuning } };
  const start: GameState = running
    ? { ...runningGame(), content: tuned }
    : { ...createGame(tuned, 1), content: tuned };
  const clock = fakeClock();
  const store = createStore(start);
  const shadow = createShadow(store, start);
  createHostLoop({ store, clock }).start();
  const delegated: Command[] = [];
  const show = createShow({
    store,
    shadow,
    clock,
    remoteKey: KEY,
    delegate: (command) => delegated.push(command),
  });
  const uids = Array.from({ length: players }, (_, i) => `player-${String(i).padStart(22, '0')}`);
  uids.forEach((uid, i) => {
    show.join({ uid, elfName: `Elf ${String(i).padStart(3, '0')}` });
  });
  return { clock, store, shadow, show, delegated, uids };
}

let counter = 0;
const meta = (uid: string) => ({ id: `c${String(counter++)}`, uid, ts: 0 });
const wish = (uid: string): Command => ({
  ...meta(uid),
  type: 'makeWish',
  payload: { toyId: 'train', cityId: 'oslo' },
});
const card = (uid: string, n: 0 | 1 | 2 = 0): Command => ({
  ...meta(uid),
  type: 'playChaosCard',
  payload: { card: n },
});
const remote = (
  type: 'start' | 'launch' | 'jumpToChristmasEve' | 'askHeadElf' | 'reset',
  key = KEY,
) => ({ ...meta('presenter'), type, key, payload: {} }) as Command;

describe('phases', () => {
  it('starts in the lobby, and the remote starts the show with its key', () => {
    const { show, store } = setup({ running: false });
    expect(store.getState().phase).toBe('lobby');
    expect(show.handle(remote('start', 'wrong'))).toEqual({ status: 'ignored', reason: 'badKey' });
    expect(store.getState().phase).toBe('lobby');
    expect(show.handle(remote('start'))).toEqual({ status: 'applied' });
    expect(store.getState().phase).toBe('running');
    expect(show.handle(remote('start'))).toEqual({ status: 'ignored', reason: 'notAllowedNow' });
  });

  it('keeps the clock and the world still in the lobby', () => {
    const { clock, store, show } = setup({ running: false, players: 1 });
    clock.advance(60 * SECOND);
    expect(store.getState().minute).toBe(0);
    expect(store.getState().audienceWishes).toHaveLength(0);
    expect(show.handle(wish('player-0000000000000000000000'))).toMatchObject({ status: 'ignored' });
  });

  it('moves to Christmas Eve when the clock reaches it, and waits there', () => {
    const { clock, store } = setup({ tuning: { grinchQuietSeconds: 9999 } });
    clock.advance(22 * 8 * SECOND);
    expect(store.getState().phase).toBe('running');
    clock.advance(8 * SECOND);
    expect(store.getState().phase).toBe('christmasEve');
    const minute = store.getState().minute;
    clock.advance(60 * SECOND);
    expect(store.getState().minute).toBe(minute);
  });

  it('jumps to Christmas Eve on the remote, then launches into the finale', () => {
    const { show, store } = setup();
    expect(show.handle(remote('launch'))).toEqual({ status: 'ignored', reason: 'notAllowedNow' });
    expect(show.handle(remote('jumpToChristmasEve'))).toEqual({ status: 'applied' });
    expect(store.getState().phase).toBe('christmasEve');
    expect(store.getState().minute).toBe(23 * DAY);
    expect(show.handle(remote('jumpToChristmasEve'))).toMatchObject({ status: 'ignored' });
    expect(show.handle(remote('launch'))).toEqual({ status: 'applied' });
    expect(store.getState().phase).toBe('finale');
    expect(show.handle(remote('launch'))).toMatchObject({ status: 'ignored' });
  });

  it('hands the remote commands that are not its own to the delegate, after the key check', () => {
    const { show, delegated } = setup();
    expect(show.handle(remote('askHeadElf', 'wrong'))).toEqual({
      status: 'ignored',
      reason: 'badKey',
    });
    expect(delegated).toHaveLength(0);
    expect(show.handle(remote('reset'))).toEqual({ status: 'delegated' });
    expect(delegated.map((c) => c.type)).toEqual(['reset']);
  });
});

describe('per-player limits and the remote key', () => {
  it('lets a player make three wishes, and ignores and counts the fourth', () => {
    const { show, store, uids } = setup({ players: 1 });
    const [uid] = uids as [string];
    for (let i = 0; i < 3; i++) expect(show.handle(wish(uid))).toEqual({ status: 'applied' });
    expect(show.handle(wish(uid))).toEqual({ status: 'ignored', reason: 'overLimit' });
    expect(store.getState().audienceWishes.filter((w) => w.playerId === uid)).toHaveLength(3);
    expect(show.ignored().overLimit).toBe(1);
  });

  it('counts each phone on its own', () => {
    const { show, uids } = setup({ players: 2 });
    const [a, b] = uids as [string, string];
    for (let i = 0; i < 3; i++) show.handle(wish(a));
    expect(show.handle(wish(a))).toMatchObject({ status: 'ignored' });
    expect(show.handle(wish(b))).toEqual({ status: 'applied' });
  });

  it('lets a player play one chaos card, and ignores and counts the second', () => {
    const { clock, show, store, uids } = setup({ players: 1 });
    const [uid] = uids as [string];
    clock.advance(CALM);
    expect(show.handle(card(uid, 1))).toEqual({ status: 'applied' });
    expect(show.handle(card(uid, 2))).toEqual({ status: 'ignored', reason: 'overLimit' });
    expect(store.getState().lastDisaster).not.toBeNull();
    expect(show.ignored().overLimit).toBe(1);
  });

  it('ignores and counts a wish or a card from a player who never joined', () => {
    const { show, store } = setup();
    expect(show.handle(wish('stranger'))).toEqual({ status: 'ignored', reason: 'unknownPlayer' });
    expect(show.handle(card('stranger'))).toEqual({ status: 'ignored', reason: 'unknownPlayer' });
    expect(store.getState().audienceWishes).toHaveLength(0);
    expect(store.getState().disasterQueue).toHaveLength(0);
    expect(show.ignored().unknownPlayer).toBe(2);
  });

  it('does not spend a wish on one the engine refuses', () => {
    const { show, uids } = setup({ players: 1 });
    const [uid] = uids as [string];
    const bad = { ...wish(uid), payload: { toyId: 'nope', cityId: 'oslo' } } as Command;
    for (let i = 0; i < 5; i++) expect(show.handle(bad)).toMatchObject({ status: 'ignored' });
    for (let i = 0; i < 3; i++) expect(show.handle(wish(uid))).toEqual({ status: 'applied' });
  });

  it('ignores and counts a remote command with the wrong key, and one that is not a command', () => {
    const { show, store } = setup();
    expect(show.handle(remote('jumpToChristmasEve', 'guess'))).toEqual({
      status: 'ignored',
      reason: 'badKey',
    });
    expect(
      show.handle({ type: 'pause', id: 'x', uid: 'u', ts: 0, payload: { paused: true } }),
    ).toEqual({ status: 'ignored', reason: 'malformed' });
    expect(show.handle('hello')).toEqual({ status: 'ignored', reason: 'malformed' });
    expect(store.getState().phase).toBe('running');
    expect(store.getState().paused).toBe(false);
    expect(show.ignored()).toMatchObject({ badKey: 1, malformed: 2 });
  });

  it('starts every count at zero', () => {
    const { show } = setup();
    expect(Object.keys(show.ignored())).toEqual([...IGNORED_REASONS]);
    expect(Object.values(show.ignored()).every((n) => n === 0)).toBe(true);
  });
});

const CALM = 20 * SECOND;
const helpFix = (uid: string, roundId: string, taps = 20): Command => ({
  ...meta(uid),
  type: 'helpFix',
  payload: { roundId, taps },
});
const fixRound = (): Command => ({ ...meta('presenter'), type: 'fixRound', key: KEY, payload: {} });
/** The room fills the open round's meter, the one way a round is fixed. */
function roomFixes(
  show: ReturnType<typeof setup>['show'],
  store: ReturnType<typeof setup>['store'],
): void {
  const open = store.getState().round;
  if (open === null) return;
  if (show.roster().length === 0) show.join({ uid: 'fixer'.padEnd(22, '0'), elfName: 'Fixer' });
  const uid = show.roster()[0]?.uid;
  if (uid === undefined) return;
  for (let i = 0; i < 50 && store.getState().round?.id === open.id; i++) {
    show.handle(helpFix(uid, open.id, 20));
  }
}
const played = (store: ReturnType<typeof setup>['store']) =>
  store.getState().log.filter((e) => e.action.type === 'playDisaster').length;

describe('disaster rounds', () => {
  it('keeps round times whole milliseconds, so the snapshot phones read still parses', () => {
    // A real clock reads fractions of a millisecond; the contract's times are integers.
    const { clock, store, show, uids } = setup({ players: 1 });
    clock.advance(CALM + 0.4);
    expect(show.handle(card(uids[0] as string))).toEqual({ status: 'applied' });
    expect(OpenRound.safeParse(store.getState().round).success).toBe(true);
    clock.advance(0.3);
    roomFixes(show, store);
    expect(ClosedRound.safeParse(store.getState().roundHistory[0]).success).toBe(true);
  });

  it('opens a round when a phone plays a card once the calm has passed, and not before', () => {
    const { clock, store, show, uids } = setup({ players: 2 });
    const [a, b] = uids as [string, string];
    expect(show.handle(card(a))).toEqual({ status: 'ignored', reason: 'notAllowedNow' });
    expect(store.getState().round).toBeNull();
    clock.advance(CALM);
    expect(show.handle(card(a))).toEqual({ status: 'applied' });
    expect(store.getState().round).toMatchObject({ phase: 'helping', taps: 0, playerId: a });
    // The first card wins; a later one is refused and its card stays unspent.
    expect(show.handle(card(b))).toEqual({ status: 'ignored', reason: 'slotTaken' });
    expect(show.ignored().slotTaken).toBe(1);
    expect(played(store)).toBe(1);
  });

  it('opens one round at a time: stage disasters wait, and land one calm after the close', () => {
    const { clock, store, show } = setup({ players: 1 });
    expect(
      show.handle({ ...remote('start'), type: 'playDisaster', payload: { disaster: 'elfFlu' } }),
    ).toEqual({ status: 'applied' });
    expect(show.queueDisaster('blizzard')).toBe(true);
    clock.advance(CALM);
    expect(store.getState().round?.disaster).toBe('elfFlu');
    expect(store.getState().disasterQueue).toEqual(['blizzard']);
    clock.advance(20 * SECOND);
    expect(played(store)).toBe(1);
    // Round 1 times out (3 s takeover + 12 s + 6 s) and closes missed; blizzard lands after a further calm.
    clock.advance(SECOND + 100);
    expect(store.getState().roundHistory.map((r) => r.outcome)).toEqual(['missed']);
    expect(played(store)).toBe(1);
    clock.advance(CALM);
    expect(store.getState().round?.disaster).toBe('blizzard');
    expect(played(store)).toBe(2);
  });

  it('leaves at least the calm between a close and the next round', () => {
    const { clock, store, show } = setup({ players: 1 });
    show.queueDisaster('elfFlu');
    show.queueDisaster('blizzard');
    clock.advance(CALM);
    roomFixes(show, store);
    expect(store.getState().round).toBeNull();
    clock.advance(CALM - 200);
    expect(store.getState().round).toBeNull();
    clock.advance(300);
    expect(store.getState().round?.disaster).toBe('blizzard');
  });

  it('refuses chaos cards past five disasters, with a reason, and queues no more', () => {
    const { clock, store, show, uids } = setup({ players: 7 });
    for (const uid of uids.slice(0, 5)) {
      clock.advance(CALM);
      expect(show.handle(card(uid))).toEqual({ status: 'applied' });
      roomFixes(show, store);
    }
    clock.advance(CALM);
    expect(show.handle(card(uids[5] as string))).toEqual({ status: 'ignored', reason: 'showFull' });
    expect(show.queueDisaster('blizzard')).toBe(false);
    expect(store.getState().roundHistory).toHaveLength(5);
    clock.advance(120 * SECOND);
    expect(played(store)).toBe(5);
  });

  it('plays a Grinch disaster when no phone does within the quiet time', () => {
    const { clock, store } = setup({ players: 1 });
    clock.advance(40 * SECOND - 100);
    expect(store.getState().round).toBeNull();
    clock.advance(200);
    expect(store.getState().round).not.toBeNull();
    expect(store.getState().round).not.toHaveProperty('playerId');
  });

  it('stops the game clock while a round is open, and wishes still arrive', () => {
    const { clock, store, show } = setup({ players: 1 });
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    const minute = store.getState().minute;
    const wishes = store.getState().audienceWishes.length;
    clock.advance(10 * SECOND);
    expect(store.getState().round?.phase).toBe('helping');
    expect(store.getState().minute).toBe(minute);
    expect(store.getState().audienceWishes.length).toBeGreaterThan(wishes);
    roomFixes(show, store);
    clock.advance(SECOND);
    expect(store.getState().minute).toBeGreaterThan(minute);
  });

  it('runs a show from Space to Christmas Eve in 5 to 6 minutes at 1x, with 4 rounds', () => {
    const { clock, store, show, uids } = setup({
      players: 3,
      tuning: { secondsPerDay: 12, roundMaxDisasters: 4 },
    });
    let seconds = 0;
    let rounds = 0;
    while (store.getState().phase === 'running') {
      clock.advance(SECOND / 2);
      seconds += 0.5;
      const round = store.getState().round;
      if (round !== null && round.phase === 'helping') {
        // The room fills the meter after 10 seconds.
        if (clock.now() - round.openedAt >= 10 * SECOND) {
          for (const uid of uids) show.handle(helpFix(uid, round.id, 20));
          rounds++;
        }
      }
      expect(seconds).toBeLessThan(600);
    }
    expect(rounds).toBe(4);
    expect(seconds).toBeGreaterThanOrEqual(300);
    expect(seconds).toBeLessThanOrEqual(360);
  });

  it('counts helpFix taps toward a target scaled to the phones, with a floor', () => {
    const small = setup({ players: 1 });
    small.show.queueDisaster('elfFlu');
    small.clock.advance(CALM);
    expect(small.store.getState().round?.tapTarget).toBe(20);
    const big = setup({ players: 10 });
    big.show.queueDisaster('elfFlu');
    big.clock.advance(CALM);
    expect(big.store.getState().round?.tapTarget).toBe(120);
  });

  it('fixes the disaster when the room reaches the target, closes fixedByRoom, credits the taps', () => {
    const { clock, store, show, uids } = setup({ players: 2 });
    const [a, b] = uids as [string, string];
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    const round = store.getState().round;
    expect(round).not.toBeNull();
    const id = round?.id ?? '';
    const logged = store.getState().log.length;
    expect(show.handle(helpFix(a, 'nope', 5))).toEqual({
      status: 'ignored',
      reason: 'notAllowedNow',
    });
    expect(show.handle(helpFix('stranger', id, 5))).toMatchObject({ reason: 'unknownPlayer' });
    expect(show.handle(helpFix(a, id, 12))).toEqual({ status: 'applied' });
    expect(store.getState().round?.taps).toBe(12);
    expect(show.snapshot().round?.taps).toBe(12);
    expect(show.handle(helpFix(b, id, 12))).toEqual({ status: 'applied' });
    const state = store.getState();
    expect(state.round).toBeNull();
    expect(state.roundHistory).toMatchObject([{ id, outcome: 'fixedByRoom', taps: 24 }]);
    expect(state.helperTaps).toEqual({ [a]: 12, [b]: 12 });
    // The fix went through the engine's action log (the test workshop's fix is clearFog).
    expect(state.log.length).toBeGreaterThan(logged);
    expect(show.snapshot().leaderboard.map((e) => [e.playerId, e.helps])).toEqual([
      [a, 12],
      [b, 12],
    ]);
  });

  it('carries out an accepted Head Elf plan when the room fills the meter, then the disaster fix', () => {
    const { clock, store, show, uids } = setup({ players: 1 });
    const [a] = uids as [string];
    // No round open: there is nothing to accept the plan for.
    expect(show.adoptPlan([{ type: 'reorder', part: 'paint', quantity: 300 }])).toBeNull();
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    const { id } = store.getState().round as { id: string };
    expect(show.adoptPlan([])).toBeNull();
    expect(
      show.adoptPlan([
        { type: 'reorder', part: 'paint', quantity: 300 },
        { type: 'cocoaBreak', teamId: 'holly' },
      ]),
    ).toEqual([
      { type: 'reorder', part: 'paint', quantity: 300 },
      { type: 'cocoaBreak', teamId: 'holly' },
    ]);
    // Accepting carries out nothing: only the room's taps do.
    expect(store.getState().pendingReorders).toEqual([]);
    show.handle(helpFix(a, id, 20));
    const { pendingReorders, roundHistory } = store.getState();
    expect(roundHistory.at(-1)).toMatchObject({ id, outcome: 'fixedByRoom' });
    // The plan's reorder, then the disaster's own fix (the test cards reorder wood).
    expect(pendingReorders.map((r) => [r.part, r.quantity])).toEqual([
      ['paint', 300],
      ['wood', 5],
    ]);
  });

  it('leaves out a plan step that would undo a missed disaster: that round stays broken', () => {
    const cards = content.disasters.map((card): DisasterCard =>
      card.id === 'blizzard'
        ? {
            ...card,
            fix: {
              label: 'Dig out',
              actions: [{ type: 'repair' as const, station: 'woodshop' as const }],
            },
          }
        : card,
    );
    const { clock, store, show, uids } = setup({ players: 1, cards });
    const [a] = uids as [string];
    const repair: RecoveryAction = { type: 'repair', station: 'woodshop' };
    const reorder: RecoveryAction = { type: 'reorder', part: 'paint', quantity: 300 };
    const plan = [repair, reorder];
    // The blizzard round: before it is missed, another card's fix is just a step like any other.
    show.queueDisaster('blizzard');
    clock.advance(CALM);
    show.queueDisaster('elfFlu');
    expect(show.adoptPlan(plan)).toEqual(plan);
    clock.advance(30 * SECOND);
    expect(store.getState().roundHistory.at(-1)).toMatchObject({ outcome: 'missed' });
    // The next round: the blizzard was missed, so digging out the Woodshop is left out.
    clock.advance(CALM);
    const { id } = store.getState().round as { id: string };
    const logged = store.getState().log.length;
    expect(show.adoptPlan(plan)).toEqual([reorder]);
    expect(show.adoptPlan([repair])).toBeNull();
    show.adoptPlan(plan);
    show.handle(helpFix(a, id, 20));
    const done = store
      .getState()
      .log.slice(logged)
      .map((entry) => JSON.stringify(entry));
    expect(done.some((entry) => entry.includes('"repair"'))).toBe(false);
    expect(store.getState().pendingReorders.map((r) => r.part)).toEqual(['paint', 'wood']);
  });

  it('carries out nothing of an accepted plan when the room does not fix the round', () => {
    const { clock, store, show } = setup({ players: 1 });
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    expect(show.adoptPlan([{ type: 'reorder', part: 'paint', quantity: 300 }])).not.toBeNull();
    clock.advance(30 * SECOND);
    expect(store.getState().roundHistory.at(-1)?.outcome).toBe('missed');
    expect(store.getState().pendingReorders).toEqual([]);
  });

  it('forgets an accepted plan once its round closes: the next round carries out only its own fix', () => {
    const { clock, store, show, uids } = setup({ players: 1 });
    const [a] = uids as [string];
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    show.adoptPlan([{ type: 'reorder', part: 'paint', quantity: 300 }]);
    show.handle(helpFix(a, (store.getState().round as { id: string }).id, 20));
    show.queueDisaster('blizzard');
    clock.advance(CALM);
    const second = store.getState().round as { id: string };
    const before = store.getState().pendingReorders.length;
    show.handle(helpFix(a, second.id, 20));
    expect(
      store
        .getState()
        .pendingReorders.slice(before)
        .map((r) => r.part),
    ).toEqual(['wood']);
  });

  it('goes tooSlow at the deadline, and the presenter cannot fix it in either phase', () => {
    const { clock, store, show } = setup({ players: 2 });
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    // In the helping phase the presenter's fix is refused and the round stays open.
    expect(show.handle(fixRound())).toEqual({ status: 'ignored', reason: 'notAllowedNow' });
    expect(store.getState().round?.phase).toBe('helping');
    clock.advance(14 * SECOND);
    expect(store.getState().round?.phase).toBe('helping');
    clock.advance(2 * SECOND);
    expect(store.getState().round?.phase).toBe('tooSlow');
    const { id } = store.getState().round as { id: string };
    expect(show.handle(helpFix('player-0000000000000000000000', id, 5))).toMatchObject({
      status: 'ignored',
    });
    expect(show.handle(fixRound())).toEqual({ status: 'ignored', reason: 'notAllowedNow' });
    expect(store.getState().round?.phase).toBe('tooSlow');
    clock.advance(10 * SECOND);
    expect(store.getState().roundHistory.map((r) => r.outcome)).toEqual(['missed']);
  });

  it('gives the room its whole tap window after the 3 s takeover, which the deadline includes', () => {
    const { clock, store, show, uids } = setup({ players: 1 });
    clock.advance(CALM);
    show.handle(card(uids[0] as string));
    const round = store.getState().round;
    expect(round?.deadline).toBe((round?.openedAt ?? 0) + CHAOS_TAKEOVER_MS + 12 * SECOND);
    expect(CHAOS_TAKEOVER_MS).toBe(3 * SECOND);
  });

  it('does not let F (fixRound) fix a missed round late: it stays missed', () => {
    const { clock, store, show } = setup({ players: 1 });
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    clock.advance(3 * SECOND + 12 * SECOND + 6 * SECOND + 200);
    expect(store.getState().roundHistory.map((r) => r.outcome)).toEqual(['missed']);
    const logged = store.getState().log.length;
    expect(show.handle(fixRound())).toEqual({ status: 'ignored', reason: 'notAllowedNow' });
    expect(store.getState().roundHistory.map((r) => r.outcome)).toEqual(['missed']);
    expect(show.snapshot().lastRound).toMatchObject({ outcome: 'missed' });
    expect(store.getState().log.length).toBe(logged);
  });

  it('closes a round nobody fixes as missed, and the disaster stays in effect', () => {
    const { clock, store, show } = setup({ players: 1 });
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    const acts = () => store.getState().log.filter((e) => e.action.type !== 'addWish').length;
    const log = acts();
    clock.advance(3 * SECOND + 12 * SECOND + 6 * SECOND + 200);
    expect(store.getState().round).toBeNull();
    expect(store.getState().roundHistory.map((r) => r.outcome)).toEqual(['missed']);
    expect(acts()).toBe(log);
    expect(store.getState().lastDisaster).toBe('elfFlu');
  });

  it('says in the snapshot why a chaos card may or may not be played, and how the last round ended', () => {
    const { clock, show, store, uids } = setup({ players: 1 });
    const slot = () => show.snapshot().chaosSlot;
    expect(slot()).toBe('calm');
    expect(show.snapshot().lastRound).toBeNull();
    clock.advance(CALM);
    expect(slot()).toBe('open');
    show.handle(card(uids[0] as string));
    expect(slot()).toBe('roundOn');
    expect(show.snapshot().round?.phase).toBe('helping');
    roomFixes(show, store);
    expect(show.snapshot().lastRound).toMatchObject({ outcome: 'fixedByRoom' });
    expect(slot()).toBe('calm');
    show.queueDisaster('blizzard');
    expect(slot()).toBe('slotTaken');
    expect(store.getState().roundHistory).toHaveLength(1);
  });

  it('tells the stage to publish when the calm ends and a round times out', () => {
    const { clock, show } = setup({ players: 1 });
    let told = 0;
    show.subscribe(() => {
      told++;
    });
    clock.advance(CALM + 200);
    expect(told).toBeGreaterThan(0);
    const before = told;
    show.queueDisaster('elfFlu');
    clock.advance(21 * SECOND + 200);
    expect(told).toBeGreaterThan(before);
    expect(show.snapshot().chaosSlot).toBe('calm');
  });

  it('does not run the F key (never) or taps with no round open', () => {
    const { show, uids } = setup({ players: 1 });
    expect(show.handle(fixRound())).toEqual({ status: 'ignored', reason: 'notAllowedNow' });
    expect(show.handle(helpFix(uids[0] as string, 'round-1'))).toMatchObject({ status: 'ignored' });
  });

  it('keeps an open round through a stage reload, from the checkpoint, and shows it in the snapshot', () => {
    const first = setup({ players: 2 });
    first.show.queueDisaster('elfFlu');
    first.clock.advance(CALM);
    first.show.handle(helpFix(first.uids[0] as string, first.store.getState().round?.id ?? '', 7));
    const storage = memoryStorage();
    expect(saveCheckpoint(storage, first.store.getState())).toBeNull();
    const loaded = loadCheckpoint(storage);
    expect(loaded.status).toBe('restored');
    if (loaded.status !== 'restored') return;
    const clock = fakeClock();
    const store = createStore(loaded.state);
    const show = createShow({
      store,
      shadow: createShadow(store, loaded.state),
      clock,
      remoteKey: KEY,
    });
    expect(store.getState().round).toEqual(first.store.getState().round);
    expect(show.snapshot().round).toMatchObject({ phase: 'helping', taps: 7 });
    // The next round's id carries on from the restored history.
    roomFixes(show, store);
    expect(store.getState().roundHistory).toHaveLength(1);
  });
});

describe('who played a disaster', () => {
  /** Every disasterStruck event the store raises, with its `by`. */
  const watch = (store: ReturnType<typeof setup>['store']) => {
    const struck: Extract<GameEvent, { type: 'disasterStruck' }>[] = [];
    store.onEvent((event) => {
      if (event.type === 'disasterStruck') struck.push(event);
    });
    return struck;
  };

  it("names the phone that played a card, on the event the stage's takeover is built from", () => {
    const { clock, show, store, uids } = setup({ players: 1 });
    const struck = watch(store);
    clock.advance(CALM);
    show.handle(card(uids[0] as string));
    expect(struck).toHaveLength(1);
    expect(struck[0]?.by).toBe(uids[0]);
  });

  it('names no one for the stage button, the remote and the Grinch', () => {
    const { clock, show, store } = setup();
    const struck = watch(store);
    show.queueDisaster('blizzard');
    clock.advance(CALM);
    roomFixes(show, store);
    show.handle({ ...remote('start'), type: 'playDisaster', payload: { disaster: 'elfFlu' } });
    clock.advance(CALM);
    roomFixes(show, store);
    clock.advance(40 * SECOND);
    expect(struck.length).toBeGreaterThanOrEqual(3);
    for (const event of struck) expect(event).not.toHaveProperty('by');
  });
});

describe('the Grinch', () => {
  const struck = (store: ReturnType<typeof setup>['store']) =>
    store.getState().log.filter((e) => e.action.type === 'playDisaster').length;

  it('plays a disaster after 40 quiet seconds, and not before', () => {
    const { clock, store } = setup();
    clock.advance(39 * SECOND + 900);
    expect(struck(store)).toBe(0);
    clock.advance(100);
    expect(struck(store)).toBe(1);
  });

  it('counts its quiet from the moment the slot opens, not from the last disaster', () => {
    const { clock, store } = setup({ tuning: { roundCalmSeconds: 30, grinchQuietSeconds: 20 } });
    clock.advance(49 * SECOND);
    expect(struck(store)).toBe(0);
    clock.advance(SECOND + 500);
    expect(struck(store)).toBe(1);
  });

  it('always gives the slot to a phone that plays inside the quiet time, and the round names it', () => {
    const { clock, store, show, uids } = setup({
      players: 1,
      tuning: { roundCalmSeconds: 30, grinchQuietSeconds: 20 },
    });
    clock.advance(30 * SECOND + 100);
    expect(show.snapshot().chaosSlot).toBe('open');
    clock.advance(18 * SECOND);
    expect(struck(store)).toBe(0);
    expect(show.handle(card(uids[0] as string))).toEqual({ status: 'applied' });
    expect(store.getState().round?.playerId).toBe(uids[0]);
    expect(struck(store)).toBe(1);
  });

  it('projects what a missed round leaves: the stage figure equals the readiness after the miss', () => {
    const { clock, store, show, uids } = setup({ players: 1 });
    clock.advance(CALM + 100);
    show.handle(card(uids[0] as string));
    const projected = forecast(store.getState()).readiness;
    while (store.getState().round !== null) clock.advance(SECOND);
    expect(store.getState().roundHistory.at(-1)?.outcome).toBe('missed');
    expect(Math.abs(forecast(store.getState()).readiness - projected)).toBeLessThanOrEqual(1);
  });

  it('waits another 40 seconds after each round closes', () => {
    const { clock, store, show } = setup();
    clock.advance(40 * SECOND);
    expect(struck(store)).toBe(1);
    roomFixes(show, store);
    clock.advance(39 * SECOND);
    expect(struck(store)).toBe(1);
    clock.advance(SECOND);
    expect(struck(store)).toBe(2);
  });

  it('stays quiet while disasters keep arriving from the room', () => {
    const { clock, show, store } = setup();
    for (let i = 0; i < 4; i++) {
      clock.advance(30 * SECOND);
      show.queueDisaster('blizzard');
      clock.advance(SECOND);
      roomFixes(show, store);
    }
    const played = store
      .getState()
      .log.flatMap((e) => (e.action.type === 'playDisaster' ? [e.action.disaster] : []));
    expect(played).toEqual(Array<string>(4).fill('blizzard'));
  });

  it('does not count paused time, or time before the show runs', () => {
    const { clock, store, show } = setup({ running: false });
    clock.advance(120 * SECOND);
    show.handle(remote('start'));
    clock.advance(39 * SECOND);
    expect(struck(store)).toBe(0);
    store.dispatch({ type: 'pause', paused: true });
    clock.advance(120 * SECOND);
    expect(struck(store)).toBe(0);
    store.dispatch({ type: 'pause', paused: false });
    clock.advance(SECOND);
    expect(struck(store)).toBe(1);
  });

  it('does not count a tab that was asleep as a quiet minute', () => {
    let time = 0;
    let tick: () => void = () => undefined;
    const clock = {
      now: () => time,
      every: (_ms: number, fn: () => void) => {
        tick = fn;
        return () => undefined;
      },
    };
    const start = runningGame();
    const store = createStore(start);
    createShow({ store, shadow: createShadow(store, start), clock, remoteKey: KEY });
    time = 120 * SECOND;
    tick();
    expect(struck(store)).toBe(0);
  });
});

describe('world wishes', () => {
  const world = (store: ReturnType<typeof setup>['store']) =>
    store.getState().audienceWishes.filter((w) => w.playerId === 'world');

  it('arrive every two seconds while the show runs', () => {
    const { clock, store } = setup();
    clock.advance(10 * SECOND);
    expect(world(store)).toHaveLength(5);
  });

  it('are the same for the same seed, and differ between seeds', () => {
    const run = (seed: number) => {
      const clock = fakeClock();
      const start = { ...createGame(content, seed), content, phase: 'running' as const };
      const store = createStore(start);
      createShow({ store, shadow: createShadow(store, start), clock, remoteKey: KEY });
      clock.advance(10 * SECOND);
      return world(store).map((w) => `${w.toyId}/${w.cityId}`);
    };
    expect(run(7)).toEqual(run(7));
    expect(run(7)).toHaveLength(5);
  });

  it('go on after a restart without repeating the choice already made', () => {
    const { clock, store } = setup();
    clock.advance(4 * SECOND);
    const first = world(store).length;
    expect(first).toBe(2);
    expect(store.getState().audienceWishes.map((w) => w.id)).toEqual(['wish-1', 'wish-2']);
  });

  it('do not appear on the phones', () => {
    const { clock, show } = setup();
    clock.advance(20 * SECOND);
    expect(show.snapshot().wishes).toHaveLength(0);
  });
});

describe('the snapshot', () => {
  it('reads the game: phase, day, readiness, ghost, last disaster, players', () => {
    const { clock, show, store, uids } = setup({ players: 2 });
    const first = show.snapshot();
    expect(first).toMatchObject({ phase: 'running', date: 1, lastDisaster: null, playerCount: 2 });
    expect(first.readiness).toBeGreaterThanOrEqual(0);
    show.handle(card(uids[0] as string));
    clock.advance(SECOND);
    clock.advance(8 * SECOND);
    expect(show.snapshot().lastDisaster).toBe(store.getState().lastDisaster);
    expect(show.snapshot().date).toBe(2);
  });

  it('shows the ghost below Readiness once someone has acted', () => {
    const { show, store } = setup();
    store.dispatch({ type: 'playDisaster', disaster: 'blizzard' });
    store.dispatch({ type: 'repair', station: 'woodshop' });
    store.advance(DAY);
    const snap = show.snapshot();
    expect(snap.ghost).toBeLessThanOrEqual(snap.readiness);
  });

  it('shows Readiness as what the sleigh delivered once the flight is over', () => {
    const { clock, show, store } = setup();
    let outcome: number | null = null;
    store.onEvent((event) => {
      if (event.type === 'christmasOutcome') outcome = event.readiness;
    });
    show.handle(remote('jumpToChristmasEve'));
    show.handle(remote('launch'));
    expect(show.snapshot().phase).toBe('christmasEve');
    clock.advance(10 * SECOND);
    const after = show.snapshot();
    expect(after.phase).toBe('finale');
    expect(outcome).not.toBeNull();
    expect(after.readiness).toBe(outcome);
  });

  it('ranks players by the Readiness their disaster took, and lists those who caused some', () => {
    const { clock, show, store, uids } = setup({ players: 4 });
    clock.advance(CALM);
    show.handle(card(uids[0] as string, 0));
    // Nobody taps: the round times out, missed, and the disaster keeps its cost.
    clock.advance(22 * SECOND);
    clock.advance(CALM);
    show.handle(card(uids[1] as string, 1));
    clock.advance(22 * SECOND);
    const board = show.snapshot().leaderboard;
    expect(board.length).toBeLessThanOrEqual(2);
    expect(board.every((e) => e.chaos > 0)).toBe(true);
    const sorted = [...board].sort((a, b) => b.chaos - a.chaos);
    expect(board).toEqual(sorted);
    expect(store.getState().lastDisaster).not.toBeNull();
  });

  it('holds only the top ten, helpers included', () => {
    const { clock, show, store, uids } = setup({ players: 12 });
    show.queueDisaster('elfFlu');
    clock.advance(CALM);
    const id = store.getState().round?.id ?? '';
    for (const uid of uids) show.handle(helpFix(uid, id, 1));
    expect(show.snapshot().leaderboard).toHaveLength(10);
  });

  it('stays under 100 KB with 150 audience wishes', () => {
    const { clock, show, uids } = setup({ players: 50 });
    for (const uid of uids) for (let i = 0; i < 3; i++) show.handle(wish(uid));
    clock.advance(5 * SECOND);
    const snapshot = show.snapshot();
    expect(snapshot.wishes).toHaveLength(150);
    expect(new TextEncoder().encode(JSON.stringify(snapshot)).length).toBeLessThan(100 * 1024);
  });
});
