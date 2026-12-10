// The security rules (firestore.rules) against the Firestore emulator: `npm run test:emulator`.
// Each case is a request a real browser could make, from a signed-in user with a given uid.
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import rules from '../../firestore.rules?raw';
import { snapshot } from './testing';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-north-pole',
    firestore: { rules },
  });
});
afterAll(async () => {
  await env.cleanup();
});

const ROOM = 'ABCD';
const HOUR = 3_600_000;
const roomData = (hostUid: string, extra: Record<string, unknown> = {}) => ({
  hostUid,
  phase: 'lobby',
  createdAt: Timestamp.now(),
  expiresAt: Timestamp.fromMillis(Date.now() + 6 * HOUR),
  ...extra,
});

/** A room hosted by `host`, with players `p1` (goes by "elf-1") and `p2` (goes by "elf-2"). */
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = modular(context.firestore());
    await setDoc(doc(db, 'rooms', ROOM), roomData('host'));
    await setDoc(doc(db, 'rooms', ROOM, 'players', 'p1'), { uid: 'elf-1', elfName: 'Jingle' });
    await setDoc(doc(db, 'rooms', ROOM, 'players', 'p2'), { uid: 'elf-2', elfName: 'Tinsel' });
    await setDoc(doc(db, 'rooms', ROOM, 'public', 'snapshot'), snapshot(1));
    await setDoc(doc(db, 'rooms', ROOM, 'commands', 'old'), { id: 'old' });
  });
});

// The library hands back its compat Firestore; the modular functions accept it as a Firestore.
const modular = (db: unknown): Firestore => db as Firestore;
const as = (uid: string): Firestore => modular(env.authenticatedContext(uid).firestore());
const signedOut = (): Firestore => modular(env.unauthenticatedContext().firestore());

const wish = (uid = 'elf-1', over: Record<string, unknown> = {}) => ({
  id: 'w1',
  uid,
  ts: 5,
  type: 'makeWish',
  payload: { toyId: 'train', cityId: 'oslo' },
  ...over,
});
const remote = (type: string, payload: Record<string, unknown> = {}, over = {}) => ({
  id: 'r1',
  uid: 'remote',
  ts: 5,
  type,
  key: 'k',
  payload,
  ...over,
});
const commands = (db: Firestore) => collection(db, 'rooms', ROOM, 'commands');

describe('rooms/{room}', () => {
  it('lets a signed-in user create a room as its host', async () => {
    await assertSucceeds(setDoc(doc(as('h2'), 'rooms', 'WXYZ'), roomData('h2')));
  });

  it('refuses a room that names someone else as its host', async () => {
    await assertFails(setDoc(doc(as('h2'), 'rooms', 'WXYZ'), roomData('host')));
  });

  it('refuses a room code that is not four capital letters', async () => {
    for (const code of ['abcd', 'ABC', 'ABCDE', 'AB1D']) {
      await assertFails(setDoc(doc(as('h2'), 'rooms', code), roomData('h2')));
    }
  });

  it('refuses a room with no expiry, one in the past or one that outlives a day, or with extra fields', async () => {
    const bad = [
      roomData('h2', { expiresAt: Timestamp.fromMillis(Date.now() - HOUR) }),
      roomData('h2', { expiresAt: Timestamp.fromMillis(Date.now() + 48 * HOUR) }),
      roomData('h2', { expiresAt: 'tomorrow' }),
      roomData('h2', { phase: 'party' }),
      roomData('h2', { motd: 'hello' }),
    ];
    for (const data of bad) await assertFails(setDoc(doc(as('h2'), 'rooms', 'WXYZ'), data));
    const noExpiry: Record<string, unknown> = { ...roomData('h2') };
    delete noExpiry['expiresAt'];
    await assertFails(setDoc(doc(as('h2'), 'rooms', 'WXYZ'), noExpiry));
  });

  it('refuses a signed-out user', async () => {
    await assertFails(setDoc(doc(signedOut(), 'rooms', 'WXYZ'), roomData('h2')));
    await assertFails(getDoc(doc(signedOut(), 'rooms', ROOM)));
  });

  it('lets anyone signed in read a room by its code, but not list the rooms', async () => {
    await assertSucceeds(getDoc(doc(as('p1'), 'rooms', ROOM)));
    await assertFails(getDocs(collection(as('p1'), 'rooms')));
  });

  it('lets only the host change the phase, and nothing else about the room', async () => {
    await assertSucceeds(updateDoc(doc(as('host'), 'rooms', ROOM), { phase: 'running' }));
    await assertFails(updateDoc(doc(as('p1'), 'rooms', ROOM), { phase: 'running' }));
    await assertFails(updateDoc(doc(as('host'), 'rooms', ROOM), { phase: 'party' }));
    await assertFails(updateDoc(doc(as('host'), 'rooms', ROOM), { hostUid: 'p1' }));
    await assertFails(updateDoc(doc(as('p1'), 'rooms', ROOM), { hostUid: 'p1' }));
  });

  it('lets no one delete a room', async () => {
    await assertFails(deleteDoc(doc(as('host'), 'rooms', ROOM)));
  });
});

describe('rooms/{room}/public/snapshot', () => {
  const ref = (db: Firestore) => doc(db, 'rooms', ROOM, 'public', 'snapshot');

  it('lets the host write it', async () => {
    await assertSucceeds(setDoc(ref(as('host')), snapshot(2)));
  });

  it('lets the host write the round fields the phones read', async () => {
    const round = {
      id: 'round-1',
      disaster: 'blizzard',
      openedAt: 1,
      taps: 0,
      tapTarget: 20,
      deadline: 12001,
      phase: 'helping',
    };
    await assertSucceeds(
      setDoc(ref(as('host')), { ...snapshot(2), round, lastRound: null, chaosSlot: 'roundOn' }),
    );
    await assertFails(setDoc(ref(as('host')), { ...snapshot(2), chaosSlot: 'whenever' }));
    await assertFails(setDoc(ref(as('host')), { ...snapshot(2), somethingElse: 1 }));
  });

  it('lets the host write the ending, of a known tier, at the finale', async () => {
    const ending = { outcome: 'justSaved', why: 'Blitzen never came home.' };
    await assertSucceeds(setDoc(ref(as('host')), { ...snapshot(2), ending }));
    await assertFails(
      setDoc(ref(as('host')), { ...snapshot(2), ending: { ...ending, outcome: 'great' } }),
    );
    await assertFails(setDoc(ref(as('host')), { ...snapshot(2), ending: { ...ending, extra: 1 } }));
  });

  it('does not let a player write it', async () => {
    await assertFails(setDoc(ref(as('p1')), snapshot(2)));
    await assertFails(updateDoc(ref(as('p1')), { date: 2 }));
    await assertFails(deleteDoc(ref(as('p1'))));
  });

  it('does not let a signed-out user write or read it', async () => {
    await assertFails(setDoc(ref(signedOut()), snapshot(2)));
    await assertFails(getDoc(ref(signedOut())));
  });

  it('does not let the host of another room write it', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(modular(context.firestore()), 'rooms', 'WXYZ'), roomData('other'));
    });
    await assertFails(setDoc(ref(as('other')), snapshot(2)));
  });

  it('lets every signed-in user read it', async () => {
    await assertSucceeds(getDoc(ref(as('p1'))));
    await assertSucceeds(getDoc(ref(as('host'))));
  });

  it('refuses a snapshot that is not the contract’s shape, even from the host', async () => {
    const bad = [
      { ...snapshot(2), date: 25 },
      { ...snapshot(2), date: 1.5 },
      { ...snapshot(2), readiness: 101 },
      { ...snapshot(2), phase: 'party' },
      { ...snapshot(2), version: 2 },
      { ...snapshot(2), lastDisaster: 'meteor' },
      { ...snapshot(2), cheat: true },
      { ...snapshot(2), wishes: 'many' },
    ];
    for (const data of bad) await assertFails(setDoc(ref(as('host')), data));
    const partial: Record<string, unknown> = { ...snapshot(2) };
    delete partial['leaderboard'];
    await assertFails(setDoc(ref(as('host')), partial));
  });

  it('has no other document under public', async () => {
    await assertFails(setDoc(doc(as('host'), 'rooms', ROOM, 'public', 'other'), snapshot(2)));
  });
});

describe('rooms/{room}/players/{uid}', () => {
  const ref = (db: Firestore, uid: string) => doc(db, 'rooms', ROOM, 'players', uid);
  const record = { uid: 'elf-3', elfName: 'Holly' };

  it('lets a player write their own record', async () => {
    await assertSucceeds(setDoc(ref(as('p3'), 'p3'), record));
  });

  it('does not let a player write another player’s record', async () => {
    await assertFails(setDoc(ref(as('p3'), 'p1'), record));
    await assertFails(updateDoc(ref(as('p3'), 'p1'), { elfName: 'Grinch' }));
    await assertFails(deleteDoc(ref(as('p3'), 'p1')));
  });

  it('does not let a player rewrite their own record: it is written once', async () => {
    await assertFails(updateDoc(ref(as('p1'), 'p1'), { elfName: 'Grinch' }));
    await assertFails(setDoc(ref(as('p1'), 'p1'), { uid: 'elf-1', elfName: 'Grinch' }));
    await assertFails(deleteDoc(ref(as('p1'), 'p1')));
  });

  it('refuses a record of the wrong shape', async () => {
    const bad = [
      { uid: 'elf-3' },
      { elfName: 'Holly' },
      { ...record, extra: 1 },
      { uid: '', elfName: 'Holly' },
      { uid: 'elf-3', elfName: '' },
      { uid: 'elf-3', elfName: 'x'.repeat(41) },
      { uid: 7, elfName: 'Holly' },
    ];
    for (const data of bad) await assertFails(setDoc(ref(as('p3'), 'p3'), data));
  });

  it('refuses a record in a room that does not exist', async () => {
    await assertFails(setDoc(doc(as('p3'), 'rooms', 'NOPE', 'players', 'p3'), record));
  });

  it('shows a record to its player and to the host, and the whole list to the host only', async () => {
    await assertSucceeds(getDoc(ref(as('p1'), 'p1')));
    await assertSucceeds(getDoc(ref(as('host'), 'p1')));
    await assertFails(getDoc(ref(as('p2'), 'p1')));
    await assertSucceeds(getDocs(collection(as('host'), 'rooms', ROOM, 'players')));
    await assertFails(getDocs(collection(as('p1'), 'rooms', ROOM, 'players')));
  });
});

describe('rooms/{room}/commands/{id}', () => {
  it('lets a player send the commands a phone sends, as themselves', async () => {
    await assertSucceeds(addDoc(commands(as('p1')), wish()));
    await assertSucceeds(
      addDoc(commands(as('p1')), { ...wish(), type: 'playChaosCard', payload: { card: 2 } }),
    );
  });

  it('lets a joined player send helpFix with taps from one to the cap, and refuses the rest', async () => {
    const help = (payload: Record<string, unknown>, over: Record<string, unknown> = {}) =>
      wish('elf-1', { type: 'helpFix', payload, ...over });
    await assertSucceeds(addDoc(commands(as('p1')), help({ roundId: 'r1', taps: 1 })));
    await assertSucceeds(addDoc(commands(as('p1')), help({ roundId: 'r1', taps: 20 })));
    const bad: Record<string, unknown>[] = [
      help({ roundId: 'r1', taps: 0 }),
      help({ roundId: 'r1', taps: 21 }),
      help({ roundId: 'r1', taps: -3 }),
      help({ roundId: 'r1', taps: 2.5 }),
      help({ roundId: 'r1', taps: '5' }),
      help({ roundId: 'r1' }),
      help({ taps: 5 }),
      help({ roundId: '', taps: 5 }),
      help({ roundId: 'r'.repeat(65), taps: 5 }),
      help({ roundId: 'r1', taps: 5, extra: 1 }),
      // Sent as another player.
      wish('elf-2', { type: 'helpFix', payload: { roundId: 'r1', taps: 5 } }),
      // A phone's helpFix carrying a remote's key is neither shape.
      help({ roundId: 'r1', taps: 5 }, { key: 'k' }),
    ];
    for (const data of bad) await assertFails(addDoc(commands(as('p1')), data));
  });

  it('refuses helpFix from a user who never joined, and from the presenter’s remote', async () => {
    const data = { type: 'helpFix', payload: { roundId: 'r1', taps: 5 } };
    await assertFails(addDoc(commands(as('p9')), wish('p9', data)));
    await assertFails(addDoc(commands(as('remote')), remote('helpFix', data.payload)));
  });

  it('refuses a command sent as another player', async () => {
    await assertFails(addDoc(commands(as('p1')), wish('elf-2')));
    await assertFails(addDoc(commands(as('p1')), wish('somebody-else')));
  });

  it('refuses a command from someone who has not joined', async () => {
    await assertFails(addDoc(commands(as('p9')), wish()));
    await assertFails(addDoc(commands(as('p9')), wish('p9')));
  });

  it('refuses a malformed command', async () => {
    const bad: Record<string, unknown>[] = [
      wish('elf-1', { type: 'nope' }),
      wish('elf-1', { type: 'fly', payload: {} }),
      wish('elf-1', { payload: { toyId: 'train' } }),
      wish('elf-1', { payload: { toyId: 'train', cityId: 'oslo', extra: 1 } }),
      wish('elf-1', { payload: { toyId: '', cityId: 'oslo' } }),
      wish('elf-1', { payload: { toyId: 7, cityId: 'oslo' } }),
      wish('elf-1', { payload: 'train' }),
      wish('elf-1', { ts: -1 }),
      wish('elf-1', { ts: 1.5 }),
      wish('elf-1', { id: '' }),
      wish('elf-1', { extra: true }),
      wish('elf-1', { type: 'playChaosCard', payload: { card: 3 } }),
      wish('elf-1', { type: 'playChaosCard', payload: { card: 1, extra: 1 } }),
      // A phone's command carrying a remote's key is neither shape.
      wish('elf-1', { key: 'k' }),
    ];
    for (const data of bad) await assertFails(addDoc(commands(as('p1')), data));
    const noPayload: Record<string, unknown> = wish();
    delete noPayload['payload'];
    await assertFails(addDoc(commands(as('p1')), noPayload));
  });

  it('refuses a phone’s command from a user who never joined, even a remote', async () => {
    await assertFails(addDoc(commands(as('remote')), wish('remote')));
  });

  it('lets the presenter’s remote send its commands as itself, with its key', async () => {
    const db = as('remote');
    await assertSucceeds(addDoc(commands(db), remote('start')));
    await assertSucceeds(addDoc(commands(db), remote('pause', { paused: true })));
    await assertSucceeds(addDoc(commands(db), remote('setSpeed', { speed: 10 })));
    await assertSucceeds(addDoc(commands(db), remote('playDisaster', { disaster: 'blizzard' })));
    await assertSucceeds(addDoc(commands(db), remote('mute', { muted: false })));
    await assertSucceeds(addDoc(commands(db), remote('reset')));
    await assertSucceeds(addDoc(commands(db), remote('fixRound')));
  });

  it('refuses fixRound from a player, without the key or with a payload', async () => {
    await assertFails(addDoc(commands(as('p1')), wish('elf-1', { type: 'fixRound', payload: {} })));
    await assertFails(addDoc(commands(as('remote')), remote('fixRound', {}, { key: '' })));
    await assertFails(addDoc(commands(as('remote')), remote('fixRound', { extra: 1 })));
  });

  it('refuses a remote command with a missing key, another uid or a bad payload', async () => {
    const db = as('remote');
    const noKey: Record<string, unknown> = remote('start');
    delete noKey['key'];
    await assertFails(addDoc(commands(db), noKey));
    await assertFails(addDoc(commands(db), remote('start', {}, { key: '' })));
    await assertFails(addDoc(commands(db), remote('start', {}, { uid: 'someone-else' })));
    await assertFails(addDoc(commands(db), remote('start', { extra: 1 })));
    await assertFails(addDoc(commands(db), remote('setSpeed', { speed: 5 })));
    await assertFails(addDoc(commands(db), remote('playDisaster', { disaster: 'meteor' })));
    await assertFails(addDoc(commands(db), remote('pause', { paused: 'yes' })));
    await assertFails(addDoc(commands(db), remote('launch', {}, { extra: 1 })));
  });

  it('refuses a command in a room that does not exist, and from a signed-out user', async () => {
    await assertFails(addDoc(collection(as('p1'), 'rooms', 'NOPE', 'commands'), wish()));
    await assertFails(addDoc(commands(signedOut()), wish()));
  });

  it('lets no one change or remove a command', async () => {
    await assertFails(updateDoc(doc(as('p1'), 'rooms', ROOM, 'commands', 'old'), { id: 'x' }));
    await assertFails(deleteDoc(doc(as('host'), 'rooms', ROOM, 'commands', 'old')));
  });

  it('is read by the host only', async () => {
    await assertSucceeds(getDocs(commands(as('host'))));
    await assertFails(getDocs(commands(as('p1'))));
    await assertFails(getDoc(doc(as('p1'), 'rooms', ROOM, 'commands', 'old')));
  });

  it('keeps one room’s players out of another room', async () => {
    await env.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(modular(context.firestore()), 'rooms', 'WXYZ'), roomData('other'));
    });
    // p1 joined ABCD only: a command to WXYZ has no player record behind it.
    await assertFails(addDoc(collection(as('p1'), 'rooms', 'WXYZ', 'commands'), wish()));
  });
});
