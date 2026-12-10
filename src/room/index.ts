// room: commands in and the snapshot out, as a port with Firestore and Local adapters. Imports
// contracts only.
import type { FirebaseWebConfig } from '../contracts';
import type { RoomService } from './port';
export type { Room, RoomError, RoomService, Unsubscribe } from './port';
export { applyCommandsOnce, createCommandLedger, newCommandId } from './ledger';
export type { CommandLedger } from './ledger';
export { createLocalRoomService } from './local';
export type { LocalOptions } from './local';

/**
 * The room on Firestore for a deployment's cloud project, signed in anonymously. Loaded on demand:
 * the Firebase code is a chunk of its own, so a page that stays on the Local adapter never fetches it.
 */
export async function connectFirestoreRoomService(config: FirebaseWebConfig): Promise<RoomService> {
  const { connectFirestoreRoomService: connect } = await import('./connect');
  return connect(config);
}
