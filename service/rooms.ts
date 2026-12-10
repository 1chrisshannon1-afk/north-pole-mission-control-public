import type { AccessToken } from './google';

/** Who hosts a room. */
export interface RoomHosts {
  /** The room's host uid, or null if there is no such room. Throws if it cannot tell. */
  hostOf(room: string): Promise<string | null>;
}

/** Reads `rooms/{room}.hostUid` from Firestore as the service's identity (`datastore.viewer`). */
export function firestoreRooms(
  projectId: string,
  accessToken: AccessToken,
  fetchFn: typeof globalThis.fetch = (input, init) => globalThis.fetch(input, init),
): RoomHosts {
  return {
    async hostOf(room) {
      const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/rooms/${encodeURIComponent(room)}`;
      const response = await fetchFn(url, {
        headers: { Authorization: `Bearer ${await accessToken()}` },
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`Firestore answered ${String(response.status)}.`);
      const doc = (await response.json()) as {
        fields?: { hostUid?: { stringValue?: unknown } };
      };
      const host = doc.fields?.hostUid?.stringValue;
      return typeof host === 'string' && host !== '' ? host : null;
    },
  };
}
