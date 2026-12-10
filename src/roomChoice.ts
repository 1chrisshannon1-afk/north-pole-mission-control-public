// The composition root's choice of room adapter. The cloud room runs when `GET /api/config` names a
// cloud project and the sign-in works; otherwise the Local room runs and the screen says so
// (ground rule 7: a fallback is never silent).
import { PublicConfig, type FirebaseWebConfig } from './contracts';
import type { RoomService } from './room';

export interface RoomChoice {
  service: RoomService;
  /** Why the room is on this machine only, in words for the banner; null when it is in the cloud. */
  offline: string | null;
  /** The link to the source the finale shows, from the deployment's configuration; null when it names none or could not be read. */
  sourceUrl: string | null;
}

export interface RoomChoiceDeps {
  fetchConfig: () => Promise<unknown>;
  connect: (config: FirebaseWebConfig) => Promise<RoomService>;
  local: () => RoomService;
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

async function fetchConfig(): Promise<unknown> {
  const response = await fetch('/api/config');
  if (!response.ok) throw new Error(`the server answered ${String(response.status)}`);
  return response.json();
}

/** The real adapters. The room module is loaded here, so it stays a chunk of its own. */
async function browserDeps(): Promise<RoomChoiceDeps> {
  const rooms = await import('./room');
  return {
    fetchConfig,
    connect: rooms.connectFirestoreRoomService,
    local: rooms.createLocalRoomService,
  };
}

export async function chooseRoomService(deps?: RoomChoiceDeps): Promise<RoomChoice> {
  const { fetchConfig: read, connect, local } = deps ?? (await browserDeps());
  let config: PublicConfig;
  try {
    config = PublicConfig.parse(await read());
  } catch (error) {
    return {
      service: local(),
      offline: `The deployment's configuration could not be read (${reason(error)}), so there is no cloud room. Phones on other devices cannot join.`,
      sourceUrl: null,
    };
  }
  if (config.firebase === null) {
    return {
      service: local(),
      offline:
        'This deployment has no cloud project, so there is no cloud room. Phones on other devices cannot join.',
      sourceUrl: config.sourceUrl,
    };
  }
  try {
    return { service: await connect(config.firebase), offline: null, sourceUrl: config.sourceUrl };
  } catch (error) {
    return {
      service: local(),
      offline: `The cloud room could not be reached (${reason(error)}). Phones on other devices cannot join.`,
      sourceUrl: config.sourceUrl,
    };
  }
}
