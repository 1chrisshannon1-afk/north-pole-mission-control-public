import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  signInAnonymously,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import type { FirebaseWebConfig } from '../contracts';
import { createFirestoreRoomService } from './firestore';
import type { RoomService } from './port';

/**
 * Connect to the deployment's cloud project and sign in anonymously. It rejects when the sign-in
 * fails, so the caller can say it is falling back to a room on this machine only.
 */
export async function connectFirestoreRoomService(config: FirebaseWebConfig): Promise<RoomService> {
  const app = initializeApp(config);
  // No pop-up or redirect sign-in is wanted, so none of its code is shipped to a phone. The sign-in is
  // kept across a reload where the browser allows it, so a phone stays the same user.
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
  });
  await signInAnonymously(auth);
  return createFirestoreRoomService({ firestore: getFirestore(app), auth });
}
