// The stage route's wiring, in the composition root: the stage module may not pick a room adapter or
// a planner, so the route hands it both.
import { createElement, Fragment, type ComponentType } from 'react';
import { PLAN_ROOM_HEADER, PublicConfig } from './contracts';
import type { Explainer, Planner } from './head-elf';
import { OfflineBanner } from './OfflineBanner';
import type { Room, RoomService } from './room';
import { chooseRoomService } from './roomChoice';

/** What the service needs to know the caller hosts the room: the host's ID token and the room code. */
export interface HostCredentials {
  token: string;
  roomCode: string;
}

/** The host's credentials, or null when there is no signed-in host room (the Local room, offline). */
export type HostCredentialsSource = () => Promise<HostCredentials | null>;

/**
 * The cloud's planner when the deployment says it has a cloud project, the built-in playbook when it
 * has none or cannot be asked. The plan card names whichever wrote each plan, so a clone with no
 * cloud account still plays, and says so. Each call sends the host's token and room code; with none
 * (a Local room), the call is never made and the playbook plans.
 */
export async function pickPlanner(
  headElf: typeof import('./head-elf'),
  fetch: typeof globalThis.fetch = (input, init) => globalThis.fetch(input, init),
  credentials: HostCredentialsSource = () => Promise.resolve(null),
): Promise<Planner> {
  try {
    const response = await fetch('/api/config');
    if (!response.ok) return headElf.playbookPlanner;
    const config = PublicConfig.safeParse(await response.json());
    if (!config.success || config.data.firebase === null) return headElf.playbookPlanner;
    return {
      async plan(request, signal) {
        const host = await credentials();
        if (host === null) return headElf.playbookPlanner.plan(request, signal);
        return headElf
          .httpPlanner({
            fetch,
            headers: () =>
              Promise.resolve({
                Authorization: `Bearer ${host.token}`,
                [PLAN_ROOM_HEADER]: host.roomCode,
              }),
          })
          .plan(request, signal);
      },
    };
  } catch {
    return headElf.playbookPlanner;
  }
}

/**
 * The explanation line's port: the service's `/api/explain` for the host's room, with the host's
 * token and room code. With no cloud project, or no host room (the Local room, offline), it
 * refuses with `NoHostCredentials` and the stage keeps the scripted line and says so.
 */
export async function pickExplainer(
  headElf: typeof import('./head-elf'),
  fetch: typeof globalThis.fetch = (input, init) => globalThis.fetch(input, init),
  credentials: HostCredentialsSource = () => Promise.resolve(null),
): Promise<Explainer> {
  let cloud = false;
  try {
    const response = await fetch('/api/config');
    if (response.ok) {
      const config = PublicConfig.safeParse(await response.json());
      cloud = config.success && config.data.firebase !== null;
    }
  } catch {
    cloud = false;
  }
  return async (request, signal) => {
    const host = cloud ? await credentials() : null;
    if (host === null) throw new headElf.NoHostCredentials();
    return headElf.httpExplainer({
      fetch,
      headers: () =>
        Promise.resolve({
          Authorization: `Bearer ${host.token}`,
          [PLAN_ROOM_HEADER]: host.roomCode,
        }),
    })(request, signal);
  };
}

/**
 * Hands out the credentials of the host room the stage opens: the service is wrapped to remember it,
 * since the room does not exist until the stage creates it.
 */
export function trackHostRoom(service: RoomService): {
  service: RoomService;
  credentials: HostCredentialsSource;
} {
  let host: Room | null = null;
  return {
    service: {
      create: async () => {
        host = await service.create();
        return host;
      },
      join: (roomId) => service.join(roomId),
    },
    credentials: async () => {
      if (host?.idToken === undefined) return null;
      return { token: await host.idToken(), roomCode: host.roomId };
    },
  };
}

export async function loadStageRoute(): Promise<{ default: ComponentType }> {
  const [stage, choice, headElf] = await Promise.all([
    import('./screens/stage'),
    chooseRoomService(),
    import('./head-elf'),
  ]);
  const tracked = trackHostRoom(choice.service);
  const planner = await pickPlanner(headElf, undefined, tracked.credentials);
  const explainer = await pickExplainer(headElf, undefined, tracked.credentials);
  const StageRoute = () =>
    createElement(
      Fragment,
      null,
      choice.offline === null ? null : createElement(OfflineBanner, { reason: choice.offline }),
      createElement(stage.StageScreen, {
        service: tracked.service,
        planner,
        explainer,
        map: stage.mapStyleFromSearch(window.location.search),
        sourceUrl: choice.sourceUrl,
      }),
    );
  return { default: StageRoute };
}
