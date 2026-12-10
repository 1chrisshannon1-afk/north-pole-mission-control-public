// The engine's speed budget, on the real workshop. It lives here because sim-core's purity rule bans
// the clock inside that module, test files included.
import { describe, expect, it } from 'vitest';
import { content } from '../src/content';
import { apply, createGame, forecast, isRejected, planPlaybook, step } from '../src/sim-core';

const MINUTES = 24 * 24 * 60;

describe('sim-core speed', () => {
  it('steps 24 simulated days in under 50 ms', () => {
    // Stock that never runs out keeps every station working for all 24 days.
    const busy = { ...content, tuning: { ...content.tuning, startStockPerPart: 1_000_000 } };
    const game = createGame(busy, 1);
    step(game, MINUTES); // warm the JIT, as a running show has

    // The best of five, so a pause for garbage collection or a busy machine does not fail it.
    let best = Infinity;
    let state = game;
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      state = step(game, MINUTES).state;
      best = Math.min(best, performance.now() - start);
    }

    expect(state.minute).toBe(MINUTES);
    expect(state.built).toBeGreaterThan(1000);
    expect(best).toBeLessThan(50);
  });

  it('forecasts Christmas Readiness, a whole game ahead, in under 15 ms', () => {
    const game = { ...createGame(content, 1), phase: 'running' as const };
    // Warm the JIT, as a running show has: the first runs take two to four times the settled time.
    for (let i = 0; i < 20; i++) forecast(game);
    // The best of up to 300, stopping at the first run under the limit, so a pause for garbage
    // collection or a busy CI machine does not fail it. The forecast has to be that fast once; it
    // only fails when none of 300 runs is, which means the forecast itself is slow.
    // A healthy workshop is busy all season (no station idles for want of parts), so a forecast
    // steps every minute of it: about 5 to 7 ms on a laptop where a short-stocked one idled through
    // half of it, and 10 to 11 ms on a CI runner (seen on PR #121), which is the limit's reason.
    const LIMIT_MS = 15;
    let best = Infinity;
    for (let i = 0; i < 300 && best >= LIMIT_MS; i++) {
      const start = performance.now();
      forecast(game);
      best = Math.min(best, performance.now() - start);
    }
    expect(best).toBeLessThan(LIMIT_MS);
  });

  it('plans the playbook in under 50 ms, for any disaster on the busiest morning', () => {
    // December 2 leaves the most of the season to forecast, and the planner forecasts twice.
    const morning = step({ ...createGame(content, 1), phase: 'running' }, 24 * 60).state;
    for (const disaster of content.disasters) {
      const struck = apply(morning, { type: 'playDisaster', disaster: disaster.id });
      if (isRejected(struck)) throw new Error(`${disaster.id} was rejected: ${struck.reason}`);
      planPlaybook(struck.state);
      // The best of ten, as above.
      let best = Infinity;
      for (let i = 0; i < 10; i++) {
        const start = performance.now();
        planPlaybook(struck.state);
        best = Math.min(best, performance.now() - start);
      }
      expect(best, disaster.id).toBeLessThan(50);
    }
  });
});
