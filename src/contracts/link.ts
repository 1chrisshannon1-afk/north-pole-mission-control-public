/**
 * The presenter's remote link, `/director?room=ABCD#key=...`: the room in the query, the remote's key
 * in the fragment. A browser never sends the fragment to a server, so the key stays out of the
 * service's request logs, a proxy's and the referrer.
 */
export function directorLink(origin: string, roomId: string, key: string): string {
  const url = new URL('/director', origin);
  url.searchParams.set('room', roomId);
  url.hash = new URLSearchParams({ key }).toString();
  return url.href;
}

/** What a remote's address carries. Either part is null when the link does not have it. */
export interface DirectorLink {
  roomId: string | null;
  key: string | null;
}

/** Reads `location.search` and `location.hash`. A missing or empty part is null, never a guess. */
export function parseDirectorLink(search: string, hash: string): DirectorLink {
  const room = new URLSearchParams(search).get('room');
  const key = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash).get('key');
  return {
    roomId: room === null || room === '' ? null : room.toUpperCase(),
    key: key === null || key === '' ? null : key,
  };
}
