import { describe, expect, it } from 'vitest';
import { APP_ROUTES } from './contracts';
import { roomFromSearch } from './phoneRoute';
import { isKitPath, isPreviewPath, resolveRoute, screenLoaders } from './routes';
import { RemoteScreen } from './screens/remote';
import { StageScreen } from './screens/stage';

describe('routes', () => {
  it('has exactly the three routes the architecture names', () => {
    expect(APP_ROUTES).toEqual(['/stage', '/join', '/director']);
  });

  it.each([
    ['/stage', '/stage'],
    ['/join', '/join'],
    ['/director', '/director'],
    ['/join/', '/join'],
  ] as const)('resolves %s to %s', (pathname, route) => {
    expect(resolveRoute(pathname)).toBe(route);
  });

  it.each(['/', '', '/stagex', '/join/extra', '/STAGE', '//'])(
    'resolves %j to no route',
    (pathname) => {
      expect(resolveRoute(pathname)).toBeNull();
    },
  );

  it('lazily loads a remote that needs no props, because the route supplies the room and the key', async () => {
    const loaded = await screenLoaders['/director']();
    expect(typeof loaded.default).toBe('function');
    expect(loaded.default).not.toBe(RemoteScreen);
  });

  it('loads a stage that needs no props, because the route supplies the room', async () => {
    const loaded = await screenLoaders['/stage']();
    expect(typeof loaded.default).toBe('function');
    expect(loaded.default).not.toBe(StageScreen);
  });
});

describe('the phone route', () => {
  it('loads a screen that needs no props, because the route supplies the workshop and the room', async () => {
    const loaded = await screenLoaders['/join']();
    expect(typeof loaded.default).toBe('function');
    expect(loaded.default).not.toBe(StageScreen);
  });

  it.each([
    ['?room=abcd', 'ABCD'],
    ['?room=WXYZ&x=1', 'WXYZ'],
    ['?room=', null],
    ['', null],
  ])('reads the room from %j as %j', (search, room) => {
    expect(roomFromSearch(search)).toBe(room);
  });
});

describe('the dev-only kit gallery', () => {
  it.each(['/kit', '/kit/'])('is at %s', (pathname) => {
    expect(isKitPath(pathname)).toBe(true);
  });

  it.each(['/', '/kits', '/kit/extra', '/KIT'])('is not at %s', (pathname) => {
    expect(isKitPath(pathname)).toBe(false);
  });

  it('is not one of the app routes', () => {
    expect(resolveRoute('/kit')).toBeNull();
  });
});

describe('the dev-only Mission Control preview', () => {
  it.each(['/preview/mission-control', '/preview/mission-control/'])('is at %s', (pathname) => {
    expect(isPreviewPath(pathname)).toBe(true);
  });

  it.each(['/', '/preview', '/stage', '/preview/mission-control/x'])('is not at %s', (pathname) => {
    expect(isPreviewPath(pathname)).toBe(false);
  });

  it('is not one of the app routes', () => {
    expect(resolveRoute('/preview/mission-control')).toBeNull();
  });
});
