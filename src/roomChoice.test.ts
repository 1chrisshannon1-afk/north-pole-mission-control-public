import { describe, expect, it } from 'vitest';
import type { RoomService } from './room';
import { chooseRoomService, type RoomChoiceDeps } from './roomChoice';

const local = { name: 'local' } as unknown as RoomService;
const cloud = { name: 'cloud' } as unknown as RoomService;
const firebase = { apiKey: 'k', authDomain: 'd', projectId: 'p' };

const deps = (over: Partial<RoomChoiceDeps>): RoomChoiceDeps => ({
  fetchConfig: () => Promise.resolve({ firebase }),
  connect: () => Promise.resolve(cloud),
  local: () => local,
  ...over,
});

describe('choosing the room adapter at run time', () => {
  it('uses the cloud room when the configuration names a project and the sign-in works', async () => {
    const seen: unknown[] = [];
    const choice = await chooseRoomService(
      deps({
        connect: (config) => {
          seen.push(config);
          return Promise.resolve(cloud);
        },
      }),
    );
    expect(choice).toEqual({ service: cloud, offline: null, sourceUrl: null });
    expect(seen).toEqual([firebase]);
  });

  it('falls back to the Local room, and says so, when there is no cloud project', async () => {
    const choice = await chooseRoomService(
      deps({ fetchConfig: () => Promise.resolve({ firebase: null }) }),
    );
    expect(choice.service).toBe(local);
    expect(choice.offline).toMatch(/no cloud project/);
  });

  it('falls back, and says why, when the configuration cannot be read', async () => {
    for (const fetchConfig of [
      () => Promise.reject(new Error('the server answered 404')),
      () => Promise.resolve('<!doctype html>'),
      () => Promise.resolve({ firebase: { apiKey: 'k' } }),
    ]) {
      const choice = await chooseRoomService(deps({ fetchConfig }));
      expect(choice.service).toBe(local);
      expect(choice.offline).toMatch(/configuration could not be read/);
    }
  });

  it('passes on the link to the source the deployment names, and none when it names none', async () => {
    const named = await chooseRoomService(
      deps({
        fetchConfig: () => Promise.resolve({ firebase, sourceUrl: 'https://code.example/repo' }),
      }),
    );
    expect(named.sourceUrl).toBe('https://code.example/repo');
    const offline = await chooseRoomService(
      deps({
        fetchConfig: () =>
          Promise.resolve({ firebase: null, sourceUrl: 'https://code.example/repo' }),
      }),
    );
    expect(offline.sourceUrl).toBe('https://code.example/repo');
    const unreadable = await chooseRoomService(
      deps({ fetchConfig: () => Promise.reject(new Error('the server answered 404')) }),
    );
    expect(unreadable.sourceUrl).toBeNull();
    const refused = await chooseRoomService(
      deps({ fetchConfig: () => Promise.resolve({ firebase, sourceUrl: 'http://code.example' }) }),
    );
    expect(refused.sourceUrl).toBeNull();
  });

  it('falls back, and says why, when the cloud sign-in fails', async () => {
    const choice = await chooseRoomService(
      deps({ connect: () => Promise.reject(new Error('auth/network-request-failed')) }),
    );
    expect(choice.service).toBe(local);
    expect(choice.offline).toMatch(/auth\/network-request-failed/);
  });
});
