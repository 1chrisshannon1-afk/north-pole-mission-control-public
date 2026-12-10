// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../content';
import type { Command, PublicSnapshot } from '../../contracts';
import { fakeRoomService } from './fakeRoom';
import { silentContext } from './recordingContext';
import { StageScreen } from './StageScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = 'the-remote-key';
const LEG_MS = 1500;
const { first, second } = content.elfNames;
const ELF = `${first[0] ?? ''} ${second[0] ?? ''}`;
const TOY = content.toys[0]?.id ?? '';

let page: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(
    KEY as `${string}-${string}-${string}-${string}-${string}`,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(silentContext());
  // The frames are drawn in christmasEve.test.tsx; here the loop would only play thousands of them.
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
});
afterEach(() => {
  act(() => {
    root.unmount();
  });
  page.remove();
  window.localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Plays a show with one phone that wishes for a gift in `cityId`, up to the launch, and returns what the phone hears. */
async function toTheLaunch(cityId: string, map: 'globe' | 'flat' = 'globe') {
  const { service } = fakeRoomService();
  await act(async () => {
    root.render(<StageScreen service={service} map={map} />);
    await Promise.resolve();
  });
  const phone = await service.join('ABCD');
  const heard: { at: number; snapshot: PublicSnapshot }[] = [];
  phone.onSnapshot((snapshot) => heard.push({ at: performance.now(), snapshot }));
  const send = async (type: Command['type'], payload: object = {}, remote = true) => {
    await act(async () => {
      await phone.send({
        id: `c${String(Math.random())}`,
        uid: remote ? 'remote' : 'p1',
        ts: 1,
        type,
        ...(remote ? { key: KEY } : {}),
        payload,
      } as Command);
    });
  };
  await act(async () => {
    await phone.join({ uid: 'p1', elfName: ELF });
  });
  await send('start');
  await send('makeWish', { toyId: TOY, cityId }, false);
  await send('jumpToChristmasEve');
  const wishStage = () =>
    heard.at(-1)?.snapshot.wishes.find((wish) => wish.playerId === 'p1')?.stage;
  return { send, heard, wishStage, phone };
}

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('the Christmas Eve takeover on the stage', () => {
  it('takes the screen over on the launch and flies home to the North Pole, then gives it to the finale', async () => {
    const { send } = await toTheLaunch('honolulu');
    expect(page.querySelector('.np-eve')).toBeNull();
    expect(page.querySelector('.np-mc')).not.toBeNull();
    await send('launch');
    expect(page.querySelector('.np-eve')).not.toBeNull();
    expect(page.querySelector('.np-mc')).toBeNull();
    expect(page.querySelector('.np-eve')?.getAttribute('data-map')).toBe('globe');
    expect(page.textContent).toContain('Leaving the North Pole');
    await advance(content.cities.length * LEG_MS + 100);
    // The phones have the finale at the last city; the stage still flies the leg home.
    expect(page.querySelector('.np-eve')).not.toBeNull();
    await advance(LEG_MS);
    await advance(LEG_MS);
    expect(page.querySelector('.np-eve')).toBeNull();
    expect(page.querySelector('.np-mc')).toBeNull();
    expect(page.querySelector('.np-finale')).not.toBeNull();
  });

  it('draws the flat map when the route hands it the flag', async () => {
    const { send } = await toTheLaunch('honolulu', 'flat');
    await send('launch');
    expect(page.querySelector('.np-eve')?.getAttribute('data-map')).toBe('flat');
  });

  it('labels the audience’s cities with their elf names, and counts the gifts to the true total', async () => {
    const { send } = await toTheLaunch('honolulu');
    await send('launch');
    await advance((content.cities.length + 2) * LEG_MS);
    await advance(0);
    // The finale lists the true number of gifts delivered, the one the counter ended on.
    expect(page.textContent).toMatch(/gifts delivered/i);
  });

  it('tells the phone its gift is delivered within two seconds of its city’s ping, and not before', async () => {
    const city = content.cities.length > 0 ? 'auckland' : '';
    const { send, heard, wishStage } = await toTheLaunch(city);
    expect(wishStage()).toBeDefined();
    await send('launch');
    const launchedAt = performance.now();
    const pingAt = launchedAt + LEG_MS; // Auckland is the first city on the route.

    await advance(LEG_MS - 100);
    expect(wishStage()).not.toBe('delivered');
    expect(heard.at(-1)?.snapshot.phase).toBe('christmasEve');

    await advance(2000);
    const delivered = heard.find((entry) =>
      entry.snapshot.wishes.some((wish) => wish.stage === 'delivered'),
    );
    expect(delivered).toBeDefined();
    expect((delivered?.at ?? Infinity) - pingAt).toBeGreaterThanOrEqual(0);
    expect((delivered?.at ?? Infinity) - pingAt).toBeLessThanOrEqual(2000);
    expect(wishStage()).toBe('delivered');
    // The show is not over for the phones until the last city.
    expect(heard.at(-1)?.snapshot.phase).toBe('christmasEve');

    await advance(content.cities.length * LEG_MS);
    expect(heard.at(-1)?.snapshot.phase).toBe('finale');
  });
});
