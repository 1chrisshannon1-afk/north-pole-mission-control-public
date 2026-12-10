import type { Command, PlayerRecord, PublicSnapshot } from '../contracts';

export type Unsubscribe = () => void;

/** Something the room refused or could not read or reach. Shown, never swallowed. */
export interface RoomError {
  readonly reason: 'invalid-message' | 'not-host' | 'unavailable';
  readonly detail: string;
}

/**
 * One side of one show's room. The host holds the room it created; phones and the remote hold a
 * room they joined. Only the host receives commands and publishes the snapshot.
 */
export interface Room {
  readonly roomId: string;
  readonly role: 'host' | 'guest';
  /**
   * Who this side is to the room: the sign-in's uid on the cloud room. The presenter's remote
   * stamps it on its commands, and the cloud's rules accept a remote command only under it.
   */
  readonly uid: string;
  /** A player takes a place in the room, once. The host hears of it through `onPlayer`. */
  join(player: PlayerRecord): Promise<void>;
  /** Ask the host to do something. Delivery may repeat; the host's ledger applies each id once. */
  send(command: Command): Promise<void>;
  /** Host only: every command that reaches the room, repeats included. */
  onCommand(handler: (command: Command) => void): Unsubscribe;
  /** Host only: a player has joined. */
  onPlayer(handler: (player: PlayerRecord) => void): Unsubscribe;
  /** Host only: replace the public snapshot. Rejects on a guest. */
  publish(snapshot: PublicSnapshot): Promise<void>;
  /** Everyone: each new snapshot, and the latest one when it was published before subscribing. */
  onSnapshot(handler: (snapshot: PublicSnapshot) => void): Unsubscribe;
  /** A message the room dropped as unreadable, or a call a role may not make. */
  onError(handler: (error: RoomError) => void): Unsubscribe;
  /**
   * Host only, and only on an adapter with a sign-in: the signed-in user's ID token, which proves to
   * the service that the caller hosts this room. Absent on the Local adapter, which has no sign-in.
   */
  idToken?(): Promise<string>;
  close(): void;
}

/** The edge between screens, as a service: an adapter implements this and passes the contract suite. */
export interface RoomService {
  /** Open a new room as its host. */
  create(): Promise<Room>;
  /** Open an existing room as a guest. */
  join(roomId: string): Promise<Room>;
}
