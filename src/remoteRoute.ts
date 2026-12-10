// The remote route's wiring, in the composition root: the remote module may not import content or
// pick a room adapter, so the route hands it both, and the room and key from the link.
import { createElement, Fragment, type ComponentType } from 'react';
import { parseDirectorLink } from './contracts';
import { OfflineBanner } from './OfflineBanner';
import { chooseRoomService } from './roomChoice';

export async function loadRemoteRoute(): Promise<{ default: ComponentType }> {
  const [remote, workshop, choice] = await Promise.all([
    import('./screens/remote'),
    import('./content'),
    chooseRoomService(),
  ]);
  const RemoteRoute = () => {
    const { roomId, key } = parseDirectorLink(window.location.search, window.location.hash);
    return createElement(
      Fragment,
      null,
      choice.offline === null ? null : createElement(OfflineBanner, { reason: choice.offline }),
      createElement(remote.RemoteScreen, {
        service: choice.service,
        roomId,
        remoteKey: key,
        disasters: workshop.content.disasters.map(({ id, name }) => ({ id, name })),
      }),
    );
  };
  return { default: RemoteRoute };
}
