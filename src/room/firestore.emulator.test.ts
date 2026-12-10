// The Firestore adapter against the Auth and Firestore emulators: `npm run test:emulator`.
// The host and the guests are different browsers, so each side gets its own app and sign-in.
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore';
import { afterAll, describe, expect, it, vi } from 'vitest';
import type { PublicSnapshot } from '../contracts';
import { createFirestoreRoomService, type FirestoreOptions } from './firestore';
import type { RoomService } from './port';
import { player, roomContract, snapshot, wish } from './testing';

const apps: FirebaseApp[] = [];
let counter = 0;

/** A service for one browser: its own app, its own anonymous user. */
function browser(options: FirestoreOptions = {}): RoomService {
  const app = initializeApp(
    { projectId: 'demo-north-pole', apiKey: 'demo-key' },
    `browser-${String(counter++)}`,
  );
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const firestore = getFirestore(app);
  connectFirestoreEmulator(firestore, '127.0.0.1', 8080);
  return createFirestoreRoomService({ firestore, auth }, options);
}

afterAll(async () => {
  await Promise.all(apps.map((app) => deleteApp(app)));
});

/** The stage and the phones are separate browsers: `create` is the host's, `join` a phone's. */
function show(options: FirestoreOptions = {}): { host: RoomService; phone: () => RoomService } {
  return { host: browser(options), phone: () => browser(options) };
}

roomContract('Firestore', () => {
  const { host, phone } = show({ snapshotIntervalMs: 50 });
  const guest = phone();
  return { create: () => host.create(), join: (id) => guest.join(id) };
});

describe('the Firestore adapter on the emulator', () => {
  it('stores a room that expires, owned by its creator', async () => {
    const { host } = show();
    const room = await host.create();
    const app = apps.at(-1);
    if (app === undefined) throw new Error('no app');
    const stored = (await getDoc(doc(getFirestore(app), 'rooms', room.roomId))).data();
    expect(stored?.['phase']).toBe('lobby');
    expect(stored?.['hostUid']).toBe(getAuth(app).currentUser?.uid);
    const expires = (stored?.['expiresAt'] as { toMillis(): number }).toMillis();
    expect(expires).toBeGreaterThan(Date.now());
    room.close();
  });

  it('refuses to join a room that does not exist, and says so', async () => {
    const { phone } = show();
    await expect(phone().join('QQQQ')).rejects.toThrow('QQQQ');
  });

  it('takes another room code when one is already in use', async () => {
    const codes = ['AAAA', 'AAAA', 'BBBB'];
    const first = await browser({ newRoomId: () => 'AAAA' }).create();
    const second = await browser({ newRoomId: () => codes.shift() ?? 'CCCC' }).create();
    expect(first.roomId).toBe('AAAA');
    expect(second.roomId).toBe('BBBB');
    first.close();
    second.close();
  });

  it('shows a phone’s name to the host once, however often the phone announces itself', async () => {
    const { host, phone } = show();
    const stage = await host.create();
    const seen: string[] = [];
    stage.onPlayer((p) => seen.push(p.elfName));
    const guest = await phone().join(stage.roomId);
    await guest.join(player);
    await guest.join(player);
    await vi.waitFor(() => {
      expect(seen).toEqual(['Jingle']);
    });
    stage.close();
    guest.close();
  });

  it('does not let a guest send a command as another player, and reports it', async () => {
    const { host, phone } = show();
    const stage = await host.create();
    const guest = await phone().join(stage.roomId);
    await guest.join(player);
    await expect(guest.send({ ...wish(), uid: 'somebody-else' })).rejects.toThrow();
    stage.close();
    guest.close();
  });

  it('writes the snapshot at most once an interval, and only when it changed', async () => {
    const { host, phone } = show({ snapshotIntervalMs: 400 });
    const stage = await host.create();
    const guest = await phone().join(stage.roomId);
    const seen: number[] = [];
    guest.onSnapshot((s: PublicSnapshot) => seen.push(s.date));
    await stage.publish(snapshot(1));
    await vi.waitFor(() => {
      expect(seen).toEqual([1]);
    });
    const moves = [2, 3, 4, 5].map((day) => stage.publish(snapshot(day)));
    await stage.publish(snapshot(5));
    await Promise.all(moves);
    await vi.waitFor(() => {
      expect(seen.at(-1)).toBe(5);
    });
    // Four changes inside the interval became one write: the guest saw 1 and then 5, nothing between.
    expect(seen).toEqual([1, 5]);
    stage.close();
    guest.close();
  });

  it('reports a snapshot it could not write instead of swallowing it', async () => {
    const { phone } = show();
    const guest = await phone().join((await show().host.create()).roomId);
    const errors: string[] = [];
    guest.onError((e) => errors.push(e.reason));
    await expect(guest.publish(snapshot(1))).rejects.toThrow();
    expect(errors).toEqual(['not-host']);
    guest.close();
  });
});
