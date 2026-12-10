import { Component, lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { APP_ROUTES, type AppRoute } from './contracts';
import { isKitPath, isPreviewPath, resolveRoute, screenLoaders } from './routes';

const screens: Record<AppRoute, ComponentType> = {
  '/stage': lazy(screenLoaders['/stage']),
  '/join': lazy(screenLoaders['/join']),
  '/director': lazy(screenLoaders['/director']),
};

// The gallery exists only in development: `import.meta.env.DEV` is false in a production build, so
// the bundler drops this branch and the gallery's code never ships.
const KitGallery = import.meta.env.DEV
  ? lazy(() => import('./ui-kit').then((m) => ({ default: m.KitGallery })))
  : null;

// Mission Control drawn from a frozen game, for the design pass: dev only, like the gallery.
const MissionControlPreview = import.meta.env.DEV
  ? lazy(() => import('./screens/stage').then((m) => ({ default: m.MissionControlPreview })))
  : null;

/** A screen whose code fails to download says so instead of leaving a blank page. */
class ScreenLoadError extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render() {
    if (this.state.failed) {
      return (
        <main role="alert">
          <h1>This screen failed to load</h1>
          <p>Check the connection and reload the page.</p>
        </main>
      );
    }
    return this.props.children;
  }
}

export function App({ pathname }: { pathname: string }) {
  if (KitGallery !== null && isKitPath(pathname)) {
    return (
      <ScreenLoadError>
        <Suspense fallback={<p>Loading…</p>}>
          <KitGallery />
        </Suspense>
      </ScreenLoadError>
    );
  }
  if (MissionControlPreview !== null && isPreviewPath(pathname)) {
    return (
      <ScreenLoadError>
        <Suspense fallback={<p>Loading…</p>}>
          <MissionControlPreview />
        </Suspense>
      </ScreenLoadError>
    );
  }
  const route = resolveRoute(pathname);
  if (route === null) {
    return (
      <main>
        <h1>North Pole Mission Control</h1>
        <p>There is no screen at {pathname}. Open one of these:</p>
        <ul>
          {APP_ROUTES.map((path) => (
            <li key={path}>
              <a href={path}>{path}</a>
            </li>
          ))}
        </ul>
      </main>
    );
  }
  const Screen = screens[route];
  return (
    <ScreenLoadError>
      <Suspense fallback={<p>Loading…</p>}>
        <Screen />
      </Suspense>
    </ScreenLoadError>
  );
}
