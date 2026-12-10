// The whole round show, run by a machine (issue #117): a stage and two phones on the Local room.
// Both phones join by typed name; Space starts; the stage is green ON TRACK; a phone plays chaos and a
// round opens on all three screens; both phones tap and the meter fills (FIXED by the room, the gauge
// climbs); a second round times out and F fixes it; a third is left missed and the stage turns red;
// Christmas Eve; L launches; the sleigh leaves and returns to the North Pole; the finale names the Top
// Helper and the Top Chaos Agent. The same show at a 390x844 phone and at a 360x740 phone.
//
// Time is the stage's fake clock, as in golden-path.spec.ts; the phones run on the real clock.
import { expect, test, type Locator, type Page } from '@playwright/test';

const VIEWPORTS = [
  { name: '390x844', width: 390, height: 844 },
  { name: '360x740', width: 360, height: 740 },
];

/** Lets React and the room's messages that are already queued finish. */
async function settle(page: Page): Promise<void> {
  const flush = () =>
    new Promise<void>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        resolve();
      };
      channel.port2.postMessage(0);
    });
  await page.evaluate(flush);
  await page.evaluate(flush);
}

async function advance(stage: Page, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 100) {
    await stage.clock.runFor(Math.min(100, left));
    await settle(stage);
  }
}

async function skip(stage: Page, ms: number): Promise<void> {
  await stage.clock.runFor(ms);
  await settle(stage);
}

async function advanceUntil(
  stage: Page,
  done: () => Promise<boolean>,
  limitMs: number,
  what: string,
): Promise<void> {
  for (let spent = 0; spent <= limitMs; spent += 100) {
    if (await done()) return;
    await advance(stage, 100);
  }
  throw new Error(`${what} did not happen within ${String(limitMs)} ms of stage time`);
}

async function key(stage: Page, name: string): Promise<void> {
  await stage.bringToFront();
  await stage.mouse.click(1, 1);
  await stage.keyboard.press(name);
}

const valueOf = async (meter: Locator): Promise<number> =>
  Number(await meter.getAttribute('aria-valuenow'));

for (const viewport of VIEWPORTS) {
  test(`the round show, a stage and two phones at ${viewport.name}`, async ({ context }) => {
    test.setTimeout(120_000);
    const stage = await context.newPage();
    await stage.clock.install();
    // Frames are held (not run) until the flight, whose caption is drawn by a frame: `frames(true)` runs one.
    await stage.addInitScript(() => {
      const w = window as unknown as {
        __held: FrameRequestCallback | null;
        __raf: typeof window.requestAnimationFrame;
      };
      w.__held = null;
      w.__raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => {
        w.__held = cb;
        return 0;
      };
    });
    /** Runs the one frame the stage asked for (and so asks for the next, which is held again). */
    const frame = () =>
      stage.evaluate(() => {
        const w = window as unknown as {
          __held: FrameRequestCallback | null;
          __raf: typeof window.requestAnimationFrame;
        };
        const cb = w.__held;
        w.__held = null;
        if (cb) w.__raf(cb);
      });
    await stage.goto('/stage?seed=1224');
    const size = { width: viewport.width, height: viewport.height };
    // Two phones are two pages of one context, which share localStorage, and a phone remembers its elf there:
    // each phone gets a private in-memory storage, as two real phones have.
    const phoneStorage = () => {
      const data = new Map<string, string>();
      const shim = {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
      };
      Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });
    };
    const ada = await context.newPage();
    await ada.addInitScript(phoneStorage);
    await ada.setViewportSize(size);
    const bo = await context.newPage();
    await bo.addInitScript(phoneStorage);
    await bo.setViewportSize(size);

    const gauge = stage.getByRole('meter', { name: 'Christmas Readiness' });
    const tag = stage.locator('.np-mc__tag');
    const round = stage.getByLabel('Disaster round');
    const moment = stage.locator('.np-moment');
    const names = { ada: 'Pip Tinsel', bo: 'Jingle Bo' };

    await test.step('both phones join by typed name', async () => {
      const room = stage.locator('.np-lobby__room');
      await expect(room).toHaveText(/^[A-Z]{4}$/);
      const code = await room.innerText();
      for (const [phone, name] of [
        [ada, names.ada],
        [bo, names.bo],
      ] as const) {
        await phone.goto(`/join?room=${code}`);
        await phone.getByLabel('Keep this one or type your own').fill(name);
        await phone.getByRole('button', { name: 'Join' }).click();
        await expect(phone.getByRole('status')).toHaveText('Live with the stage');
      }
      await expect(stage.locator('.np-lobby__count')).toContainText('2elves have joined');
      await expect(stage.locator('.np-lobby__names')).toContainText(names.ada);
      await expect(stage.locator('.np-lobby__names')).toContainText(names.bo);
    });

    await test.step('Space starts the show and the stage is green ON TRACK', async () => {
      await stage.clock.pauseAt(Date.now() + 2000);
      await key(stage, ' ');
      await expect(gauge).toBeVisible();
      await key(stage, '1');
      await expect(tag).toHaveText(/ON TRACK/);
    });
    const calm = await valueOf(gauge);

    await test.step('round 1: a phone plays chaos and a round opens on all three screens', async () => {
      await skip(stage, 20_000);
      await ada.getByRole('button', { name: /Cause chaos/ }).click();
      await ada.getByRole('button', { name: 'Face-down chaos card 2' }).click();
      await ada.waitForTimeout(300);
      await advanceUntil(stage, async () => (await round.count()) > 0, 1500, 'the round opening');
      await expect(round).toContainText(names.ada);
      await expect(ada.getByLabel('Help fix it')).toBeVisible();
      await expect(bo.getByLabel('Help fix it')).toBeVisible();
      await expect(tag).toHaveText(/DISASTER/);
    });
    const hit = await valueOf(gauge);
    expect(hit).toBeLessThan(calm);

    await test.step('both phones tap: the meter fills, FIXED by the room, the gauge climbs', async () => {
      // A tap clears the chaos takeover that covers the button for the first seconds.
      for (const phone of [ada, bo]) {
        const takeover = phone.locator('button.np-chaos');
        if (await takeover.count()) await takeover.click();
      }
      // A tap meant for the takeover never counts: HELP FIX IT waits half a second after it goes
      // (the browser's clock is the test's, so the half second is stage time). Let the phones
      // take in the closed takeover first, so the half second starts from it.
      await ada.waitForTimeout(500);
      await skip(stage, 700);
      const taps = [
        ada.getByRole('button', { name: 'HELP FIX IT', exact: true }),
        bo.getByRole('button', { name: 'HELP FIX IT', exact: true }),
      ];
      for (let i = 0; i < 12; i++) {
        for (const tap of taps) await tap.click();
      }
      // The taps reach the stage in real time, in batches.
      await ada.waitForTimeout(500);
      await advanceUntil(stage, async () => (await moment.count()) > 0, 3000, 'the FIXED moment');
      await expect(moment).toContainText('FIXED by the room');
      await expect.poll(() => valueOf(gauge)).toBeGreaterThan(hit);
      await expect(bo.getByText(/fixed/i).first()).toBeVisible();
    });

    await test.step('round 2: nobody taps, it times out, and F fixes nothing', async () => {
      // The round-end card closes itself in this jump; the phone then ignores taps for a moment (stage time).
      await skip(stage, 18_500);
      await bo.waitForTimeout(300);
      await skip(stage, 1_500);
      await bo.getByRole('button', { name: /Cause chaos/ }).click();
      await bo.getByRole('button', { name: 'Face-down chaos card 1' }).click();
      await bo.waitForTimeout(300);
      await advanceUntil(stage, async () => (await round.count()) > 0, 1500, 'round 2 opening');
      await expect(round).toContainText(names.bo);
      // 3 s takeover and 20 s to tap, then it is too slow.
      await skip(stage, 24_000);
      await expect(round).toHaveAttribute('data-phase', 'tooSlow');
      await expect(round).toContainText('too slow');
      // The presenter has no key that fixes it: the round closes missed.
      await skip(stage, 8_000);
      await advance(stage, 200);
      await expect(round).toHaveCount(0);
      await expect(moment).toContainText('Missed');
    });

    await test.step('round 3: left missed, the stage turns red', async () => {
      await key(stage, 'c');
      await skip(stage, 19_000);
      await advanceUntil(stage, async () => (await round.count()) > 0, 3000, 'round 3 opening');
      await skip(stage, 24_000);
      await expect(round).toHaveAttribute('data-phase', 'tooSlow');
      await skip(stage, 8_000);
      await advance(stage, 200);
      await expect(round).toHaveCount(0);
      await expect(tag).toHaveText(/DISASTER/);
      await expect(stage.locator('.np-mc__story')).toHaveAttribute('data-tone', 'bad');
    });

    await test.step('Christmas Eve: L launches, the sleigh leaves and returns to the North Pole', async () => {
      await key(stage, '3');
      const launch = stage.getByRole('button', { name: /LAUNCH THE SLEIGH/ });
      await advanceUntil(stage, async () => (await launch.count()) > 0, 20_000, 'Christmas Eve');
      await key(stage, 'l');
      await expect(stage.getByText('CHRISTMAS EVE')).toBeVisible();
      const where = stage.locator('.np-eve__where');
      const seen: string[] = [];
      const finale = stage.locator('.np-finale');
      // Sample the caption about once a second of stage time: one frame, then the clock on 900 ms.
      for (let spent = 0; spent < 150_000 && (await finale.count()) === 0; spent += 1000) {
        await frame();
        await advance(stage, 100);
        if ((await where.count()) > 0) seen.push(await where.innerText());
        await skip(stage, 900);
      }
      expect(seen[0]).toContain('Leaving the North Pole');
      const home = seen.some((line) => /Home to the North Pole/.test(line));
      expect(home).toBe(true);
    });

    await test.step('the finale names the Top Helper and the Top Chaos Agent', async () => {
      const finale = stage.locator('.np-finale');
      await expect(finale).toBeVisible();
      const helper = finale.getByLabel('Top Helper');
      await expect(helper).toContainText(/taps/);
      await expect(helper).toContainText(names.ada);
      await expect(helper).toContainText(names.bo);
      const chaos = finale.getByLabel('Top Chaos Agent');
      await expect(chaos).toContainText(names.ada);
      await expect(chaos).toContainText(names.bo);
      await expect(ada.locator('.np-finale-card')).toBeVisible();
    });
  });
}
