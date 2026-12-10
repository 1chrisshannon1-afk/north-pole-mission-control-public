import { describe, expect, it } from 'vitest';
import {
  createWalkers,
  MAX_WALKERS,
  pickWalkers,
  type WalkerScene,
  type WalkerSpots,
  type WalkerWish,
} from './walkers';

/** The strip as the stage lays it out: six stations, then Parts and Reindeer, eight cells across. */
const SPOTS: WalkerSpots = { xs: Array.from({ length: 6 }, (_, i) => (i + 0.5) / 8), laneY: 0.78 };
const stationX = (i: number): number => SPOTS.xs[i] ?? 0;
const scene = (wishes: WalkerWish[]): WalkerScene => ({ wishes, spots: SPOTS });

const wish = (id: string, over: Partial<WalkerWish> = {}): WalkerWish => ({
  id,
  name: 'Chris',
  emoji: '🧸',
  stage: 'building',
  station: 0,
  ...over,
});
const many = (n: number): WalkerWish[] =>
  Array.from({ length: n }, (_, i) => wish(`w${String(i)}`));
const run = (w: ReturnType<typeof createWalkers>, ms: number) => {
  for (let t = 0; t < ms; t += 16) w.tick(16);
};

describe('which wishes get a walker', () => {
  it('are the ones in flight: not wrapped, not delivered', () => {
    const picked = pickWalkers(
      [
        wish('a', { stage: 'queued', station: null }),
        wish('b'),
        wish('c', { stage: 'wrapped' }),
        wish('d', { stage: 'delivered' }),
      ],
      6,
    );
    expect(picked.map((w) => w.id)).toEqual(['a', 'b']);
  });

  it('are the 6 oldest when more are in flight: the rest wait their turn', () => {
    const picked = pickWalkers(many(10), MAX_WALKERS);
    expect(picked.map((w) => w.id)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5']);
  });
});

describe('the walkers', () => {
  it('carry the wish’s toy and the player’s name', () => {
    const w = createWalkers();
    w.update(scene([wish('a', { name: 'Maya', emoji: '🚂' })]), 6, true);
    expect(w.view()[0]).toMatchObject({ name: 'Maya', emoji: '🚂' });
  });

  it('never show more than 6: the oldest wishes walk, the extras wait for a place', () => {
    const w = createWalkers();
    const wishes = many(10);
    w.update(scene(wishes), 6, true);
    for (let t = 0; t < 8000; t += 16) {
      w.tick(16);
      w.update(scene(wishes), 6, true);
      expect(w.view().length).toBeLessThanOrEqual(MAX_WALKERS);
    }
    expect(w.view().map((v) => v.id)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4', 'w5']);
  });

  it('show none when the strip is not on screen', () => {
    const w = createWalkers();
    w.update(null, 6, true);
    expect(w.view()).toHaveLength(0);
  });

  it('show none where the limit is 0', () => {
    const w = createWalkers();
    w.update(scene(many(3)), 0, true);
    expect(w.view()).toHaveLength(0);
  });

  it('walk to the station the wish is at and stop there, on the top edge of the strip', () => {
    const w = createWalkers();
    w.update(scene([wish('a', { station: 2 })]), 6, true);
    run(w, 4000);
    const [one] = w.view();
    expect(one?.moving).toBe(false);
    expect(one?.y).toBe(SPOTS.laneY);
    expect(Math.abs((one?.x ?? 0) - stationX(2))).toBeLessThan(0.06);
  });

  it('move on station by station as the wish is built', () => {
    const w = createWalkers();
    w.update(scene([wish('a', { station: 0 })]), 6, true);
    run(w, 4000);
    const first = w.view()[0]?.x ?? 0;
    w.update(scene([wish('a', { station: 1 })]), 6, true);
    run(w, 4000);
    const second = w.view()[0]?.x ?? 0;
    w.update(scene([wish('a', { station: 2 })]), 6, true);
    run(w, 4000);
    expect(second).toBeGreaterThan(first);
    expect(w.view()[0]?.x).toBeGreaterThan(second);
  });

  it('wait where they are while the wish stays at a broken or backed-up station', () => {
    const w = createWalkers();
    w.update(scene([wish('a', { station: 3 })]), 6, true);
    run(w, 30_000);
    const at = w.view()[0]?.x;
    expect(Math.abs((at ?? 0) - stationX(3))).toBeLessThan(0.01);
    for (let i = 0; i < 20; i += 1) {
      w.update(scene([wish('a', { station: 3 })]), 6, true);
      run(w, 1000);
    }
    expect(w.view()[0]?.x).toBe(at);
    expect(w.view()[0]?.moving).toBe(false);
  });

  it('give walkers that share a station their own places, so no tag covers another', () => {
    const w = createWalkers();
    const wishes = many(6);
    w.update(scene(wishes), 6, true);
    for (let t = 0; t < 12_000; t += 16) {
      w.tick(16);
      w.update(scene(wishes), 6, true);
    }
    const xs = w
      .view()
      .map((v) => v.x)
      .sort((p, q) => p - q);
    expect(xs).toHaveLength(6);
    for (let i = 1; i < xs.length; i += 1)
      expect((xs[i] ?? 0) - (xs[i - 1] ?? 0)).toBeGreaterThan(0.1);
  });

  it('keep every walker inside the screen, with room for its tag', () => {
    const w = createWalkers();
    const wishes = many(6);
    w.update(scene(wishes), 6, true);
    for (let t = 0; t < 20_000; t += 16) {
      w.tick(16);
      w.update(scene(wishes), 6, true);
      for (const v of w.view()) {
        expect(v.x).toBeGreaterThanOrEqual(0.05);
        expect(v.x).toBeLessThanOrEqual(0.95);
        expect(v.y).toBeLessThanOrEqual(SPOTS.laneY);
        expect(v.y).toBeGreaterThan(SPOTS.laneY - 0.01);
      }
    }
  });

  describe('a trip', () => {
    /** Walk one wish that is built at once (the speed a wish can be built at) and note the trip. */
    const trip = () => {
      const w = createWalkers();
      w.update(scene([wish('a', { station: 0 })]), 6, true);
      const built = [wish('a', { stage: 'wrapped', station: null })];
      let ms = 0;
      const stood = new Array<number>(6).fill(0);
      while (w.view().length > 0 && ms < 60_000) {
        w.tick(16);
        w.update(scene(built), 6, true);
        ms += 16;
        const x = w.view()[0]?.x ?? -1;
        SPOTS.xs.forEach((sx, i) => {
          if (Math.abs(x - sx) < 0.004 && w.view()[0]?.moving === false)
            stood[i] = (stood[i] ?? 0) + 16;
        });
      }
      return { ms, stood };
    };

    it('lasts at least 8 s door to door, however fast the wish is built', () => {
      expect(trip().ms).toBeGreaterThanOrEqual(8000);
    });

    it('stands at least 1.2 s at every station it visits, even for a wish already built', () => {
      for (const t of trip().stood) expect(t).toBeGreaterThanOrEqual(1200);
    });
  });

  it('walk a finished wish off to the sleigh at the right edge, and then it is gone', () => {
    const w = createWalkers();
    w.update(scene([wish('a', { station: 5 })]), 6, true);
    run(w, 30_000);
    expect(Math.abs((w.view()[0]?.x ?? 0) - stationX(5))).toBeLessThan(0.01);
    w.update(scene([wish('a', { stage: 'wrapped', station: null })]), 6, true);
    run(w, 1000);
    expect(w.view()[0]?.leaving).toBe(true);
    expect(w.view()[0]?.x).toBeGreaterThan(stationX(5));
    run(w, 6000);
    expect(w.view()).toHaveLength(0);
  });

  it('give a wish that was built while it waited for a place its walk all the same', () => {
    const w = createWalkers();
    w.update(scene([wish('a', { stage: 'wrapped', station: null })]), 6, true);
    expect(w.view().map((v) => v.id)).toEqual(['a']);
    run(w, 30_000);
    expect(w.view()).toHaveLength(0);
    // ...and it walks once only.
    w.update(scene([wish('a', { stage: 'wrapped', station: null })]), 6, true);
    expect(w.view()).toHaveLength(0);
  });

  it('where nothing may walk: stand at the station from the first frame, and just go when done', () => {
    const w = createWalkers();
    w.update(scene([wish('a', { station: 4 })]), 6, false);
    const [one] = w.view();
    expect(one?.moving).toBe(false);
    expect(Math.abs((one?.x ?? 0) - stationX(4))).toBeLessThan(0.06);
    w.tick(16);
    expect(w.view()[0]?.x).toBe(one?.x);
    w.update(scene([wish('a', { stage: 'wrapped' })]), 6, false);
    expect(w.view()).toHaveLength(0);
  });

  it('lets a walker whose wish has been delivered finish its walk', () => {
    const w = createWalkers();
    w.update(scene([wish('a')]), 6, true);
    w.update(scene([wish('a', { stage: 'delivered' })]), 6, true);
    expect(w.view()).toHaveLength(1);
    run(w, 30_000);
    expect(w.view()).toHaveLength(0);
  });
});
