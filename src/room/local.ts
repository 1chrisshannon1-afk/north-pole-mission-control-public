import { Command, PlayerRecord, PublicSnapshot } from '../contracts';
import type { Room, RoomError, RoomService, Unsubscribe } from './port';

/** What travels on the channel. Every message is parsed again on arrival. */
type Wire =
  | { kind: 'command'; command: unknown }
  | { kind: 'player'; player: unknown }
  | { kind: 'snapshot'; snapshot: unknown }
  | { kind: 'hello' };

export interface LocalOptions {
  /** Makes the room code for `create`. Defaults to four letters. */
  newRoomId?: () => string;
  /** The channel constructor, so a test can stand in for the browser's. */
  channel?: (name: string) => BroadcastChannel;
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomRoomId(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (b) => LETTERS[b % LETTERS.length]).join('');
}

/** Run a step as a promise, so a throw becomes a rejection the caller can handle. */
function attempt<T>(step: () => T): Promise<T> {
  try {
    return Promise.resolve(step());
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
}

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
}

function openRoom(
  roomId: string,
  role: 'host' | 'guest',
  open: (name: string) => BroadcastChannel,
): Room {
  const channel = open(`npmc-room-${roomId}`);
  const commands = new Handlers<Command>();
  const players = new Handlers<PlayerRecord>();
  const snapshots = new Handlers<PublicSnapshot>();
  const errors = new Handlers<RoomError>();
  let latest: PublicSnapshot | null = null;
  let closed = false;

  const post = (message: Wire): void => {
    if (closed) throw new Error('The room is closed.');
    channel.postMessage(message);
  };
  const invalid = (detail: string): void => {
    errors.emit({ reason: 'invalid-message', detail });
  };

  channel.onmessage = (event: MessageEvent<Wire | null>) => {
    const message = event.data;
    if (message?.kind === 'command' && role === 'host') {
      const parsed = Command.safeParse(message.command);
      if (parsed.success) commands.emit(parsed.data);
      else invalid('a command did not match the contract');
    } else if (message?.kind === 'player' && role === 'host') {
      const parsed = PlayerRecord.safeParse(message.player);
      if (parsed.success) players.emit(parsed.data);
      else invalid('a player record did not match the contract');
    } else if (message?.kind === 'snapshot' && role === 'guest') {
      const parsed = PublicSnapshot.safeParse(message.snapshot);
      if (parsed.success) snapshots.emit(parsed.data);
      else invalid('a snapshot did not match the contract');
    } else if (message?.kind === 'hello' && role === 'host' && latest) {
      post({ kind: 'snapshot', snapshot: latest });
    }
  };

  return {
    roomId,
    role,
    uid: globalThis.crypto.randomUUID(),
    join: (player) =>
      attempt(() => {
        post({ kind: 'player', player: PlayerRecord.parse(player) });
      }),
    send: (command) =>
      attempt(() => {
        post({ kind: 'command', command: Command.parse(command) });
      }),
    onCommand: (handler) => commands.add(handler),
    onPlayer: (handler) => players.add(handler),
    publish: (snapshot) =>
      attempt(() => {
        if (role !== 'host') {
          errors.emit({ reason: 'not-host', detail: 'only the host publishes the snapshot' });
          throw new Error('Only the host publishes the snapshot.');
        }
        latest = PublicSnapshot.parse(snapshot);
        post({ kind: 'snapshot', snapshot: latest });
        snapshots.emit(latest);
      }),
    onSnapshot(handler) {
      const off = snapshots.add(handler);
      // A late subscriber asks the host for the latest snapshot; the host's own side has it already.
      if (role === 'guest') post({ kind: 'hello' });
      else if (latest) handler(latest);
      return off;
    },
    onError: (handler) => errors.add(handler),
    close() {
      closed = true;
      channel.close();
    },
  };
}

/** The room on a BroadcastChannel: tabs on one machine play together with no network. */
export function createLocalRoomService(options: LocalOptions = {}): RoomService {
  const newRoomId = options.newRoomId ?? randomRoomId;
  const open = options.channel ?? ((name: string) => new BroadcastChannel(name));
  return {
    create: () => attempt(() => openRoom(newRoomId(), 'host', open)),
    join: (roomId) => attempt(() => openRoom(roomId, 'guest', open)),
  };
}
