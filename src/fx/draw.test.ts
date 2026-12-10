import { describe, expect, it } from 'vitest';
import type { GameEvent } from '../contracts';
import { draw, WALKER_REACH, type Canvas2D, type Palette } from './draw';
import { createFx, FULL_LIMITS } from './model';

const palette: Palette = {
  snow: 'white',
  flash: 'red',
  tag: 'grey',
  tagText: 'black',
  confetti: ['a', 'b', 'c'],
};

/** A canvas stand-in that counts every call, so the cost of a frame is something a test can bound. */
function countingCanvas() {
  const calls: Record<string, number> = {};
  /** Every call in order, so a test can see which path a `fill` belongs to. */
  const order: string[] = [];
  const count = (name: string) => () => {
    calls[name] = (calls[name] ?? 0) + 1;
    order.push(name);
  };
  const ctx: Canvas2D = {
    clearRect: count('clearRect'),
    fillRect: count('fillRect'),
    beginPath: count('beginPath'),
    arc: count('arc'),
    fill: count('fill'),
    fillText: count('fillText'),
    save: count('save'),
    restore: count('restore'),
    fillStyle: '',
    font: '',
    globalAlpha: 1,
    textAlign: 'start',
    textBaseline: 'alphabetic',
  };
  return { ctx, calls, order, total: () => Object.values(calls).reduce((a, b) => a + b, 0) };
}

/** Every effect at its limit at once: the most a frame is ever asked to draw. */
function everythingOn() {
  const fx = createFx({ random: Math.random });
  const events: GameEvent[] = [
    { type: 'wishWrapped', wishId: 'w' },
    { type: 'disasterStruck', disaster: 'blizzard' },
    { type: 'christmasOutcome', outcome: 'saved', delivered: 1, total: 1, readiness: 100 },
  ];
  fx.setScene({
    spots: { xs: [0.06, 0.19, 0.31, 0.44, 0.56, 0.69], laneY: 0.78 },
    wishes: Array.from({ length: 30 }, (_, i) => ({
      id: `w${String(i)}`,
      name: 'Nutmeg Butterscotch',
      emoji: '🧸',
      stage: 'building' as const,
      station: i % 6,
    })),
  });
  // Walkers step in one at a time: let all six arrive.
  for (let i = 0; i < 400; i += 1) fx.tick(16);
  for (let i = 0; i < 400; i += 1) for (const e of events) fx.handle(e);
  fx.tick(16);
  return fx;
}

describe('a frame with everything on', () => {
  it('is at its limits, and draws a bounded number of calls', () => {
    const fx = everythingOn();
    const view = fx.view();
    expect(view.flakes).toHaveLength(FULL_LIMITS.snow);
    expect(view.pieces).toHaveLength(FULL_LIMITS.confetti);
    expect(view.walkers).toHaveLength(FULL_LIMITS.walkers);
    expect(view.flash).toBeGreaterThan(0);
    const { ctx, total } = countingCanvas();
    draw(ctx, view, palette, 1920, 1080);
    // Snow is three calls a flake (own path, arc, fill); the rest is one call per piece, and a few per walker.
    expect(total()).toBeLessThan(800);
  });

  it('gives every snowflake its own path, so no flake is joined to the next', () => {
    const fx = everythingOn();
    const view = fx.view();
    const { ctx, order } = countingCanvas();
    draw(ctx, view, palette, 1920, 1080);
    // One arc in a path with no moveTo draws a line from the last flake's end to this flake's start:
    // the shattered-glass triangles. Each arc must sit alone between a beginPath and a fill.
    const snow = order.filter((c) => c === 'beginPath' || c === 'arc' || c === 'fill');
    expect(snow).toHaveLength(view.flakes.length * 3);
    for (let i = 0; i < snow.length; i += 3)
      expect(snow.slice(i, i + 3)).toEqual(['beginPath', 'arc', 'fill']);
  });

  it('stays under 16 ms per frame, model and drawing, on average', () => {
    const fx = everythingOn();
    const { ctx } = countingCanvas();
    const frames = 600;
    const start = performance.now();
    for (let i = 0; i < frames; i += 1) {
      fx.tick(16);
      draw(ctx, fx.view(), palette, 1920, 1080);
      // Keep the load at its limit: a wrap and a disaster every few frames.
      if (i % 4 === 0) fx.handle({ type: 'wishWrapped', wishId: 'w' });
      if (i % 60 === 0) fx.handle({ type: 'disasterStruck', disaster: 'conveyorJam' });
    }
    const perFrame = (performance.now() - start) / frames;
    // The model and the call bookkeeping only: the canvas's own paint time is the browser's, and is
    // held down by the limits above. A generous bound, so a slow machine does not fail it.
    expect(perFrame).toBeLessThan(4);
  });

  it("writes each walker's name and its toy, and cuts a long name short", () => {
    const fx = everythingOn();
    const texts: string[] = [];
    const { ctx } = countingCanvas();
    ctx.fillText = (text: string) => {
      texts.push(text);
    };
    draw(ctx, fx.view(), palette, 1280, 720);
    expect(texts).toContain('🧸');
    expect(texts).toContain('Nutmeg');
    expect(texts).not.toContain('Nutmeg Butterscotch');
  });

  it('draws nothing when everything is off', () => {
    const fx = createFx({ settings: { effects: false } });
    fx.handle({ type: 'wishWrapped', wishId: 'w' });
    fx.tick(16);
    const { ctx, calls } = countingCanvas();
    draw(ctx, fx.view(), palette, 1920, 1080);
    expect(calls).toEqual({ clearRect: 1 });
  });
});

describe('a walker on the floor lane', () => {
  it('is drawn between the lane and WALKER_REACH above it, bobbing included, at any screen height', () => {
    for (const height of [720, 840, 1080]) {
      const width = Math.round((height * 16) / 9);
      const lane = 0.8;
      const ys: { top: number; bottom: number }[] = [];
      let size = 0;
      const base = countingCanvas();
      const ctx: Canvas2D = {
        ...base.ctx,
        fillRect: (_x, y, _w, h) => {
          ys.push({ top: y, bottom: y + h });
        },
        fillText: (_text, _x, y) => {
          ys.push({ top: y - size / 2, bottom: y + size / 2 });
        },
        set font(value: string) {
          size = Number(/(\d+)px/.exec(value)?.[1] ?? 0);
        },
        get font() {
          return '';
        },
      };
      const fx = createFx({ random: () => 0.5 });
      fx.setScene({
        spots: { xs: [0.1, 0.3, 0.5, 0.7, 0.8, 0.9], laneY: lane },
        wishes: [{ id: 'w', name: 'Sparkle', emoji: '🧸', stage: 'building', station: 2 }],
      });
      // Walking (the hop at its highest) and standing: every frame of its first walk.
      for (let i = 0; i < 400; i += 1) {
        fx.tick(16);
        ys.length = 0;
        draw(ctx, fx.view(), palette, width, height);
        for (const box of ys) {
          expect(box.bottom).toBeLessThanOrEqual(lane * height + 1);
          expect(box.top).toBeGreaterThanOrEqual((lane - WALKER_REACH) * height - 1);
        }
      }
    }
  });
});
