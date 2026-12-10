import { signInAnonymously, type Auth } from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { Command, PlayerRecord, PublicSnapshot } from '../contracts';
import type { Room, RoomError, RoomService, Unsubscribe } from './port';
import { createSnapshotWriter } from './snapshotWriter';

/** What the Firestore adapter runs on. `connectFirestore` builds it from the deployment's configuration. */
export interface FirestoreDeps {
  firestore: Firestore;
  auth: Auth;
}

export interface FirestoreOptions {
  /** Makes the room code for `create`. Defaults to four capital letters, as the rules require. */
  newRoomId?: () => string;
  /** The least time between two snapshot writes. Defaults to a second (architecture, "The room"). */
  snapshotIntervalMs?: number;
  now?: () => number;
}

/** A room lives a working day at most; the rules refuse a longer expiry. */
const ROOM_LIFETIME_MS = 12 * 3_600_000;
const SNAPSHOT_INTERVAL_MS = 1000;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const CODE_TRIES = 5;

function randomRoomId(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => LETTERS[b % LETTERS.length]).join('');
}

const message = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

class Handlers<T> {
  private readonly set = new Set<(value: T) => void>();
  add(handler: (value: T) => void): Unsubscribe {
    this.set.add(handler);
    return () => {
      this.set.delete(handler);
    };
  }
  emit(value: T): void {
    for (const handler of [...this.set]) handler(value);
  }
  get size(): number {
    return this.set.size;
  }
}

/**
 * Opens one side of a room. One Firestore listener serves every handler of a kind, and starts with
 * the first one. A document that is not the contract's shape is dropped and reported, as the Local
 * adapter does.
 */
function openRoom(
  deps: FirestoreDeps,
  roomId: string,
  role: 'host' | 'guest',
  uid: string,
  options: Required<FirestoreOptions>,
): Room {
  const { firestore } = deps;
  const roomRef = doc(firestore, 'rooms', roomId);
  const commands = new Handlers<Command>();
  const players = new Handlers<PlayerRecord>();
  const snapshots = new Handlers<PublicSnapshot>();
  const errors = new Handlers<RoomError>();
  const listeners: Unsubscribe[] = [];
  let commandsOn = false;
  let playersOn = false;
  let snapshotsOn = false;
  let latest: PublicSnapshot | null = null;
  let latestKey = '';
  let closed = false;
  let lastPhase: string | null = null;

  const unavailable = (what: string) => (error: unknown) => {
    errors.emit({ reason: 'unavailable', detail: `${what}: ${message(error)}` });
  };
  const invalid = (detail: string): void => {
    errors.emit({ reason: 'invalid-message', detail });
  };
  const open = (): void => {
    if (closed) throw new Error('The room is closed.');
  };

  const writer = createSnapshotWriter<PublicSnapshot>({
    intervalMs: options.snapshotIntervalMs,
    now: options.now,
    setTimer: (run, ms) => setTimeout(run, ms),
    clearTimer: (timer) => {
      clearTimeout(timer as ReturnType<typeof setTimeout>);
    },
    write: async (snapshot) => {
      await setDoc(doc(roomRef, 'public', 'snapshot'), snapshot);
      if (snapshot.phase !== lastPhase) {
        lastPhase = snapshot.phase;
        await updateDoc(roomRef, { phase: snapshot.phase });
      }
    },
  });

  const room: Room = {
    roomId,
    role,
    uid,
    async join(player) {
      open();
      const record = PlayerRecord.parse(player);
      // A record is written once. A phone that reopens announces itself again, so look first.
      const ref = doc(roomRef, 'players', uid);
      if ((await getDoc(ref)).exists()) return;
      await setDoc(ref, record);
    },
    async send(command) {
      open();
      // Every send is a new document, so a command delivered twice arrives twice and the host's
      // ledger applies it once.
      await addDoc(collection(roomRef, 'commands'), Command.parse(command));
    },
    onCommand(handler) {
      const off = commands.add(handler);
      if (role === 'host' && !commandsOn) {
        commandsOn = true;
        listeners.push(
          onSnapshot(
            collection(roomRef, 'commands'),
            (result) => {
              for (const change of result.docChanges()) {
                if (change.type !== 'added') continue;
                const parsed = Command.safeParse(change.doc.data());
                if (parsed.success) commands.emit(parsed.data);
                else invalid('a command did not match the contract');
              }
            },
            unavailable('The commands could not be read'),
          ),
        );
      }
      return off;
    },
    onPlayer(handler) {
      const off = players.add(handler);
      if (role === 'host' && !playersOn) {
        playersOn = true;
        listeners.push(
          onSnapshot(
            collection(roomRef, 'players'),
            (result) => {
              for (const change of result.docChanges()) {
                if (change.type !== 'added') continue;
                const parsed = PlayerRecord.safeParse(change.doc.data());
                if (parsed.success) players.emit(parsed.data);
                else invalid('a player record did not match the contract');
              }
            },
            unavailable('The players could not be read'),
          ),
        );
      }
      return off;
    },
    async publish(snapshot) {
      open();
      if (role !== 'host') {
        errors.emit({ reason: 'not-host', detail: 'only the host publishes the snapshot' });
        throw new Error('Only the host publishes the snapshot.');
      }
      const parsed = PublicSnapshot.parse(snapshot);
      // The host sees its own snapshot at once, as the Local adapter's host does.
      remember(parsed);
      try {
        await writer.push(parsed);
      } catch (error) {
        unavailable('The snapshot could not be written')(error);
        throw error;
      }
    },
    onSnapshot(handler) {
      const off = snapshots.add(handler);
      if (latest !== null) handler(latest);
      if (!snapshotsOn) {
        snapshotsOn = true;
        listeners.push(
          onSnapshot(
            doc(roomRef, 'public', 'snapshot'),
            (result) => {
              if (!result.exists()) return;
              const parsed = PublicSnapshot.safeParse(result.data());
              if (parsed.success) remember(parsed.data);
              else invalid('a snapshot did not match the contract');
            },
            unavailable('The snapshot could not be read'),
          ),
        );
      }
      return off;
    },
    onError: (handler) => errors.add(handler),
    async idToken() {
      if (role !== 'host') throw new Error('Only the host has an ID token for this room.');
      const user = deps.auth.currentUser;
      if (user === null) throw new Error('Not signed in.');
      return user.getIdToken();
    },
    close() {
      closed = true;
      writer.stop();
      for (const off of listeners.splice(0)) off();
    },
  };

  /** A snapshot is state: a repeat of the one already held is not delivered again. */
  function remember(snapshot: PublicSnapshot): void {
    const key = JSON.stringify(snapshot);
    if (key === latestKey) return;
    latest = snapshot;
    latestKey = key;
    snapshots.emit(snapshot);
  }

  return room;
}

/**
 * The room on Firestore, with anonymous sign-in. The creator of a room is its host; the security
 * rules (`firestore.rules`) hold everyone else to what a guest may write.
 */
export function createFirestoreRoomService(
  deps: FirestoreDeps,
  options: FirestoreOptions = {},
): RoomService {
  const resolved: Required<FirestoreOptions> = {
    newRoomId: options.newRoomId ?? randomRoomId,
    snapshotIntervalMs: options.snapshotIntervalMs ?? SNAPSHOT_INTERVAL_MS,
    now: options.now ?? Date.now,
  };
  const signedIn = async (): Promise<string> => {
    const user = deps.auth.currentUser ?? (await signInAnonymously(deps.auth)).user;
    return user.uid;
  };

  return {
    async create() {
      const uid = await signedIn();
      for (let attempt = 0; attempt < CODE_TRIES; attempt += 1) {
        const roomId = resolved.newRoomId();
        const ref = doc(deps.firestore, 'rooms', roomId);
        // A code in use belongs to another show: take another.
        if ((await getDoc(ref)).exists()) continue;
        const created = resolved.now();
        await setDoc(ref, {
          hostUid: uid,
          phase: 'lobby',
          createdAt: Timestamp.fromMillis(created),
          expiresAt: Timestamp.fromMillis(created + ROOM_LIFETIME_MS),
        });
        return openRoom(deps, roomId, 'host', uid, resolved);
      }
      throw new Error('Could not find a free room code. Try again.');
    },
    async join(roomId) {
      const uid = await signedIn();
      if (!(await getDoc(doc(deps.firestore, 'rooms', roomId))).exists()) {
        throw new Error(`There is no room ${roomId}.`);
      }
      return openRoom(deps, roomId, 'guest', uid, resolved);
    },
  };
}
