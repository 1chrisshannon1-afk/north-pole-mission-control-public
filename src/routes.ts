// The app's composition root maps each browser route to its screen module, loaded on demand so the
// phone route does not download the stage's code.
import type { ComponentType } from 'react';
import { APP_ROUTES, type AppRoute } from './contracts';
import { loadPhoneRoute } from './phoneRoute';
import { loadRemoteRoute } from './remoteRoute';
import { loadStageRoute } from './stageRoute';

export type ScreenLoader = () => Promise<{ default: ComponentType }>;

export const screenLoaders: Record<AppRoute, ScreenLoader> = {
  '/stage': loadStageRoute,
  '/join': loadPhoneRoute,
  '/director': loadRemoteRoute,
};

/** The route a pathname names, ignoring one trailing slash, or null when it names none. */
export function resolveRoute(pathname: string): AppRoute | null {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return APP_ROUTES.find((route) => route === path) ?? null;
}

/** The dev-only component gallery's path. It is not an app route: the production build has no such screen. */
export const KIT_PATH = '/kit';

/** True when a pathname names the gallery, ignoring one trailing slash. */
export function isKitPath(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return path === KIT_PATH;
}

/** The dev-only Mission Control design preview's path (issue #13). Like the gallery, not an app route. */
export const PREVIEW_PATH = '/preview/mission-control';

/** True when a pathname names the Mission Control preview, ignoring one trailing slash. */
export function isPreviewPath(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
  return path === PREVIEW_PATH;
}
