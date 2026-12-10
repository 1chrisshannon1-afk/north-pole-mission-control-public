// The phone route's wiring, in the composition root: the phone module may not import content or pick
// a room adapter, so the route hands it both, and the room code from the link.
import { createElement, Fragment, type ComponentType } from 'react';
import { OfflineBanner } from './OfflineBanner';
import { chooseRoomService } from './roomChoice';

/** The room a `/join?room=ABCD` link names, or null when it names none. */
export function roomFromSearch(search: string): string | null {
  const room = new URLSearchParams(search).get('room');
  return room === null || room === '' ? null : room.toUpperCase();
}

export async function loadPhoneRoute(): Promise<{ default: ComponentType }> {
  const [phone, workshop, choice] = await Promise.all([
    import('./screens/phone'),
    import('./content'),
    chooseRoomService(),
  ]);
  const PhoneRoute = () =>
    createElement(
      Fragment,
      null,
      choice.offline === null ? null : createElement(OfflineBanner, { reason: choice.offline }),
      createElement(phone.PhoneScreen, {
        content: workshop.content,
        service: choice.service,
        roomId: roomFromSearch(window.location.search),
        storage: window.localStorage,
        sourceUrl: choice.sourceUrl,
      }),
    );
  return { default: PhoneRoute };
}
