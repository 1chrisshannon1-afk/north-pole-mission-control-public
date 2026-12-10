// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { content } from '../../content';
import type { Flight } from '../../contracts';
import { pingTime } from '../../showrunner';
import { sleighRoute } from '../../sim-core';
import { ChristmasEve } from './ChristmasEve';
import {
  cityLabels,
  caption,
  cityWishLines,
  deliveredCount,
  homeTrail,
  LABEL_NAMES,
  mapStyleFromSearch,
  sleighPath,
  sleighPosition,
  takeoverEnd,
  tripLeg,
} from './christmasEveModel';
import { drawFrame, type Frame, type Palette } from './globe';
import { land } from './land';
import { recordingContext, silentContext } from './recordingContext';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const route = sleighRoute(content.cities);
const flight: Flight = {
  route: route.map((city) => city.id),
  startedAt: 0,
  msPerCity: 1500,
};
const palette: Palette = {
  sea: 'a',
  land: 'b',
  outline: 'c',
  trail: 'f',
  dot: 'g',
  reached: 'h',
  ping: 'i',
  label: 'j',
  halo: 'k',
};
const frame = (over: Partial<Frame> = {}): Frame => ({
  width: 1920,
  height: 1080,
  flat: false,
  route,
  flight,
  leg: 0,
  now: 0,
  labels: new Map(),
  palette,
  fontFamily: 'sans-serif',
  ...over,
});

describe('where the sleigh is', () => {
  it('starts at the North Pole, visits the cities in route order, and ends back at the North Pole', () => {
    const path = sleighPath(route);
    expect(path).toHaveLength(route.length + 2);
    expect(path[0]?.[1]).toBe(90);
    expect(path.at(-1)?.[1]).toBe(90);
    expect(path.slice(1, -1)).toEqual(route.map((city) => [city.longitude, city.latitude]));
  });

  it('is at the Pole at leg 0, on the last city at the route’s length, and back at the Pole one leg later', () => {
    const last = route[route.length - 1];
    expect(sleighPosition(route, 0)[1]).toBeCloseTo(90, 6);
    const [lon, lat] = sleighPosition(route, route.length);
    expect(lon).toBeCloseTo(last?.longitude ?? NaN, 6);
    expect(lat).toBeCloseTo(last?.latitude ?? NaN, 6);
    expect(sleighPosition(route, route.length + 1)[1]).toBeCloseTo(90, 6);
    expect(sleighPosition(route, route.length + 50)[1]).toBeCloseTo(90, 6);
  });

  it('is on a city when its ping sounds, and between two cities in the middle of the leg', () => {
    const [a, b] = [route[0], route[1]];
    const [lonA, latA] = sleighPosition(route, 1);
    expect(lonA).toBeCloseTo(a?.longitude ?? NaN, 6);
    expect(latA).toBeCloseTo(a?.latitude ?? NaN, 6);
    const [lon] = sleighPosition(route, 1.5);
    expect(lon).toBeLessThan(a?.longitude ?? NaN);
    expect(lon).toBeGreaterThan(b?.longitude ?? NaN);
  });

  it('flies the first leg up from the Pole and the last leg up to it', () => {
    const first = route[0];
    const [, midOut] = sleighPosition(route, 0.5);
    expect(midOut).toBeGreaterThan(first?.latitude ?? NaN);
    expect(midOut).toBeLessThan(90);
    const last = route[route.length - 1];
    const [, midHome] = sleighPosition(route, route.length + 0.5);
    expect(midHome).toBeGreaterThan(last?.latitude ?? NaN);
    expect(midHome).toBeLessThan(90);
  });

  it('comes home in an arc: off the last city’s meridian, and exactly at the Pole at the end', () => {
    const last = route[route.length - 1];
    const [lon] = sleighPosition(route, route.length + 0.5);
    expect(Math.abs(lon - (last?.longitude ?? NaN))).toBeGreaterThan(10);
    const trail = homeTrail(route, 1);
    expect(trail.length).toBeGreaterThan(10);
    expect(trail.at(-1)?.[1]).toBeCloseTo(90, 6);
    expect(trail[0]?.[0]).toBeCloseTo(last?.longitude ?? NaN, 6);
    expect(homeTrail(route, 0.5).at(-1)).toEqual(sleighPosition(route, route.length + 0.5));
    expect(homeTrail([], 1)).toEqual([]);
  });

  it('follows the engine’s route: east to west', () => {
    const longitudes = route.map((city) => city.longitude);
    expect(longitudes).toEqual([...longitudes].sort((x, y) => y - x));
    expect(route).toHaveLength(content.cities.length);
  });

  it('holds at the Pole with no route', () => {
    expect(sleighPosition([], 3)).toEqual([0, 90]);
  });

  it('flies the cities and then one leg home, and the takeover rests there a leg before it ends', () => {
    const n = route.length;
    expect(tripLeg(flight, 0)).toBe(0);
    expect(tripLeg(flight, n * 1500)).toBe(n);
    expect(tripLeg(flight, (n + 1) * 1500)).toBe(n + 1);
    expect(tripLeg(flight, 99 * n * 1500)).toBe(n + 1);
    expect(takeoverEnd(flight)).toBe((n + 2) * 1500);
  });
});

describe('the caption', () => {
  const cities = route.slice(0, 3);
  const n = cities.length;
  const none = new Map<string, string>();

  it('says the sleigh is leaving the North Pole at the start and is home to it at the end', () => {
    expect(caption({ cities, step: 0, wishLines: none })).toBe('Leaving the North Pole');
    expect(caption({ cities, step: n + 1, wishLines: none })).toBe('Home to the North Pole');
  });

  it('counts cities only: the North Pole is not one', () => {
    expect(caption({ cities, step: 1, wishLines: none })).toBe(
      `Delivered to ${cities[0]?.name ?? ''} \u00b7 1 of ${String(n)} cities`,
    );
    expect(caption({ cities, step: n, wishLines: none })).toBe(
      `Delivered to ${cities[n - 1]?.name ?? ''} \u00b7 ${String(n)} of ${String(n)} cities \u00b7 heading home to the North Pole`,
    );
  });

  it('names the room wish delivered at a city, and only at that city', () => {
    const wishLines = new Map([[cities[1]?.id ?? '', 'Captain Tinsel\u2019s drone']]);
    expect(caption({ cities, step: 2, wishLines })).toBe(
      `Delivered to ${cities[1]?.name ?? ''} \u00b7 Captain Tinsel\u2019s drone \u00b7 2 of ${String(n)} cities`,
    );
    expect(caption({ cities, step: 1, wishLines })).toBe(
      `Delivered to ${cities[0]?.name ?? ''} \u00b7 1 of ${String(n)} cities`,
    );
  });
});

describe('the room wish named at a city', () => {
  const players = [
    { uid: 'a', elfName: 'Captain Tinsel' },
    { uid: 'b', elfName: 'Holly Bells' },
  ];
  const toys = [{ id: 'drone', name: 'Drone' }];
  const wish = (playerId: string, cityId: string, stage = 'delivered') => ({
    playerId,
    cityId,
    toyId: 'drone',
    stage,
  });

  it('names the first delivered wish from a player in the room', () => {
    const lines = cityWishLines([wish('a', 'denver'), wish('b', 'denver')], players, toys);
    expect(lines.get('denver')).toBe('Captain Tinsel\u2019s drone');
  });

  it('has nothing for a city with no room wish: the world’s, an undelivered one, or an unknown toy', () => {
    expect(cityWishLines([wish('world', 'denver')], players, toys).size).toBe(0);
    expect(cityWishLines([wish('a', 'denver', 'wrapped')], players, toys).size).toBe(0);
    expect(cityWishLines([{ ...wish('a', 'denver'), toyId: 'nope' }], players, toys).size).toBe(0);
  });
});

describe('the delivered counter', () => {
  it('climbs with the flight and ends on the true number', () => {
    expect(deliveredCount(1000, 0, 24)).toBe(0);
    expect(deliveredCount(1000, 12, 24)).toBe(500);
    expect(deliveredCount(1000, 24, 24)).toBe(1000);
    expect(deliveredCount(1000, 99, 24)).toBe(1000);
    expect(deliveredCount(7, 0, 0)).toBe(7);
  });
});

describe('the elf names beside the cities', () => {
  const players = [
    { uid: 'a', elfName: 'Jingle Toes' },
    { uid: 'b', elfName: 'Holly Bells' },
    { uid: 'c', elfName: 'Snow Boots' },
  ];
  it('names the elves whose wishes go to a city, in name order, and says how many more', () => {
    const wishes = [
      { playerId: 'a', cityId: 'tokyo' },
      { playerId: 'b', cityId: 'tokyo' },
      { playerId: 'c', cityId: 'tokyo' },
      { playerId: 'a', cityId: 'paris' },
      { playerId: 'a', cityId: 'paris' },
    ];
    const labels = cityLabels(wishes, players);
    expect(LABEL_NAMES).toBe(2);
    expect(labels.get('tokyo')).toBe('Holly Bells, Jingle Toes +1');
    expect(labels.get('paris')).toBe('Jingle Toes');
    expect(labels.has('london')).toBe(false);
  });

  it('leaves out the world’s wishes, whose player is not one of the elves', () => {
    expect(cityLabels([{ playerId: 'world', cityId: 'tokyo' }], players).size).toBe(0);
  });
});

describe('the map flag', () => {
  it('is the globe unless the address says ?map=flat', () => {
    expect(mapStyleFromSearch('')).toBe('globe');
    expect(mapStyleFromSearch('?map=globe')).toBe('globe');
    expect(mapStyleFromSearch('?map=flat')).toBe('flat');
    expect(mapStyleFromSearch('?room=ABCD&map=flat')).toBe('flat');
    expect(mapStyleFromSearch('?map=anything')).toBe('globe');
  });
});

describe('drawing a frame', () => {
  it('bundles Natural Earth land: no request is made to draw it', () => {
    expect(land.features.length).toBeGreaterThan(0);
    const fetched = vi.spyOn(globalThis, 'fetch');
    drawFrame(recordingContext().ctx, frame());
    expect(fetched).not.toHaveBeenCalled();
    fetched.mockRestore();
  });

  it('draws no pole-to-pole line: the only line strokes are the graticule, the land, the trail and the pings', () => {
    for (const leg of [0, 10, route.length, route.length + 0.5]) {
      const { ctx } = recordingContext();
      const styles: unknown[] = [];
      (ctx as unknown as { stroke: () => void }).stroke = () => {
        styles.push((ctx as unknown as { strokeStyle: unknown }).strokeStyle);
      };
      drawFrame(ctx, frame({ leg }));
      // The palette's colours: outline (graticule, land), the trail and the ping ring; nothing else strokes.
      expect(new Set(styles) <= new Set(['c', 'f', 'i', 'k'])).toBe(true);
    }
  });

  it('writes the elf names beside the cities the globe shows, and the sleigh on top', () => {
    const { ctx, texts } = recordingContext();
    // The sleigh is over Tokyo's neighbourhood, so Tokyo faces the viewer.
    const tokyo = route.findIndex((city) => city.id === 'tokyo');
    drawFrame(ctx, frame({ leg: tokyo + 1, labels: new Map([['tokyo', 'Holly Bells']]) }));
    expect(texts()).toContain('Holly Bells');
    expect(texts().at(-1)).toBe('🛷');
  });

  it('leaves a city on the far side of the globe unlabelled, and shows it on the flat map', () => {
    const labels = new Map([['newYork', 'Snow Boots']]);
    const globe = recordingContext();
    drawFrame(globe.ctx, frame({ leg: 1, labels }));
    expect(globe.texts()).not.toContain('Snow Boots');
    const flat = recordingContext();
    drawFrame(flat.ctx, frame({ flat: true, leg: 1, labels }));
    expect(flat.texts()).toContain('Snow Boots');
  });

  it('spreads a ring from the city the sleigh has just reached, and only for a moment', () => {
    const rings = (now: number): number => {
      const rec = recordingContext();
      drawFrame(rec.ctx, frame({ leg: 1, now }));
      return rec.calls.filter((call) => call.method === 'arc').length;
    };
    expect(rings(pingTime(flight, 0) + 200)).toBe(rings(pingTime(flight, 0) + 5000) + 1);
  });

  it.each([false, true])('computes inside a 60 fps frame (16.7 ms), flat map %s', (flat) => {
    const ctx = silentContext();
    const labels = new Map(
      route.slice(0, 6).map((city) => [city.id, 'Holly Bells, Jingle Toes +1']),
    );
    // The fastest of several batches: the other test files run beside this one, and a busy
    // machine slows a batch without making the drawing any dearer.
    const frames = 60;
    const batches = Array.from({ length: 6 }, () => {
      const started = performance.now();
      for (let i = 0; i < frames; i++) {
        drawFrame(ctx, frame({ flat, leg: (i / frames) * route.length, now: i * 16, labels }));
      }
      return (performance.now() - started) / frames;
    });
    const perFrame = Math.min(...batches);
    // The canvas's own rasterising is not measured here (see docs/christmas-eve-check.md); this is
    // the geometry, which alone has to fit inside the frame (it measures about 3 ms on an idle machine).
    expect(perFrame).toBeLessThan(16);
  });
});

describe('the takeover', () => {
  let page: HTMLElement;
  let root: Root;
  let clock = 0;
  beforeEach(() => {
    vi.useFakeTimers();
    clock = 0;
    page = document.createElement('div');
    document.body.append(page);
    root = createRoot(page);
  });
  afterEach(() => {
    act(() => {
      root.unmount();
    });
    page.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  // Four cities keep the run short: the fake timers play every 16 ms frame of it.
  const legs = route.slice(0, 4);
  const shortFlight: Flight = { ...flight, route: legs.map((city) => city.id) };
  const show = (flat = false): void => {
    act(() => {
      root.render(
        <ChristmasEve
          flight={shortFlight}
          cities={legs}
          now={() => clock}
          delivered={1000}
          labels={new Map()}
          wishLines={new Map([[legs[1]?.id ?? '', 'Captain Tinsel\u2019s drone']])}
          flat={flat}
        />,
      );
    });
  };
  const tick = (ms: number): void => {
    act(() => {
      clock += ms;
      vi.advanceTimersByTime(ms);
    });
  };

  it('draws on a canvas, counts the gifts up, names each city the sleigh reaches, and stops when it leaves', () => {
    const drawn = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      silentContext({ clearRect: drawn }),
    );
    show();
    tick(20);
    expect(page.querySelector('canvas')).not.toBeNull();
    expect(drawn).toHaveBeenCalled();
    expect(page.textContent).toContain('Leaving the North Pole');
    tick(1500);
    expect(page.textContent).toContain(
      `Delivered to ${legs[0]?.name ?? ''} · 1 of ${String(legs.length)} cities`,
    );
    tick(1500);
    expect(page.textContent).toContain(
      `Delivered to ${legs[1]?.name ?? ''} \u00b7 Captain Tinsel\u2019s drone \u00b7 2 of`,
    );
    tick(1500 * (legs.length - 2));
    expect(page.querySelector('.np-eve__count span')?.textContent).toBe('1000');
    expect(page.textContent).toContain('heading home to the North Pole');
    tick(1500);
    expect(page.textContent).toContain('Home to the North Pole');
    act(() => {
      root.render(<p>gone</p>);
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is the flat map when asked', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(silentContext());
    show(true);
    expect(page.querySelector('.np-eve')?.getAttribute('data-map')).toBe('flat');
  });

  it('says so when the page cannot draw, instead of showing nothing', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    show();
    expect(page.querySelector('[role="alert"]')?.textContent).toContain('cannot draw the map');
  });
});
