// The stage, seen from the back of the room (issue #133): the show run at 1280x720 on the Local room,
// with a screenshot at each moment the audience sees and the layout rules checked on the page itself.
// Screenshots go to SHOT_DIR (default test-results/stage-design); the checks are the test.
import { expect, test, type Page } from '@playwright/test';

const SHOT_DIR = process.env['SHOT_DIR'] ?? 'test-results/stage-design';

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

async function key(stage: Page, name: string): Promise<void> {
  await stage.bringToFront();
  await stage.mouse.click(1, 1);
  await stage.keyboard.press(name);
}

/** The boxes of every element matching a selector that stick out past the window or past `inside`. */
async function overflowing(stage: Page, selector: string): Promise<string[]> {
  return stage.evaluate((sel) => {
    const bad: string[] = [];
    for (const el of Array.from(document.querySelectorAll(sel))) {
      const box = el.getBoundingClientRect();
      if (box.width === 0) continue;
      if (
        box.left < -1 ||
        box.top < -1 ||
        box.right > window.innerWidth + 1 ||
        box.bottom > window.innerHeight + 1
      ) {
        bad.push(`${sel} outside the window: ${el.textContent.slice(0, 40)}`);
      }
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') {
        bad.push(`${sel} clips its text: ${el.textContent.slice(0, 40)}`);
      }
    }
    return bad;
  }, selector);
}

/** True when the percentage sits wholly inside the gauge's ring, never touching its arc. */
async function percentInsideRing(stage: Page): Promise<boolean> {
  return stage.evaluate(() => {
    const ring = document.querySelector('.np-mc__ring')?.getBoundingClientRect();
    const value = document.querySelector('.np-mc__ready-value')?.getBoundingClientRect();
    if (!ring || !value) return false;
    // The arc is a ring of width 2.75 stage rem, or a tenth of a ring squeezed smaller; the number must
    // stay inside its hole.
    const arc = Math.min(
      2.75 * parseFloat(getComputedStyle(document.documentElement).fontSize),
      ring.width * 0.098,
    );
    const x = ring.width / 2 - arc;
    const dx = Math.max(
      value.right - (ring.left + ring.width / 2),
      ring.left + ring.width / 2 - value.left,
    );
    // The digits' ink is about 0.6 of their line box tall.
    const dy = value.height * 0.3;
    return Math.hypot(dx, dy) <= x;
  });
}

test('the stage at 1280x720 through the whole show', async ({ context }) => {
  test.setTimeout(300_000); // CI runs this show at about 2.7 minutes
  const stage = await context.newPage();
  await stage.clock.install();
  await stage.setViewportSize({
    width: Number(process.env['SHOT_W'] ?? 1280),
    height: Number(process.env['SHOT_H'] ?? 720),
  });
  await stage.goto('/stage?seed=1224');
  const shot = (name: string) => stage.screenshot({ path: `${SHOT_DIR}/${name}.png` });

  const phoneStorage = () => {
    const data = new Map<string, string>();
    const shim = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    };
    Object.defineProperty(window, 'localStorage', { value: shim, configurable: true });
  };

  await test.step('lobby with 3 names', async () => {
    const code = await stage.locator('.np-lobby__room').innerText();
    for (const name of ['Pip Tinsel', 'Jingle Bo', 'Snow Mitten']) {
      const phone = await context.newPage();
      await phone.addInitScript(phoneStorage);
      await phone.goto(`/join?room=${code}`);
      await phone.getByLabel('Keep this one or type your own').fill(name);
      await phone.getByRole('button', { name: 'Join' }).click();
      await expect(phone.getByRole('status')).toHaveText('Live with the stage');
    }
    await expect(stage.locator('.np-lobby__count')).toContainText('3elves have joined');
    await stage.bringToFront();
    await advance(stage, 100);
    await stage.waitForTimeout(900);
    await shot('01-lobby');
    expect(await overflowing(stage, '.np-lobby *')).toEqual([]);
  });

  const gauge = stage.getByRole('meter', { name: 'Christmas Readiness' });
  const round = stage.getByLabel('Disaster round');

  await test.step('ON TRACK', async () => {
    await stage.clock.pauseAt(Date.now() + 2000);
    await key(stage, ' ');
    await expect(gauge).toBeVisible();
    await key(stage, '1');
    await advance(stage, 500);
    await expect(stage.locator('.np-mc__tag')).toHaveText(/ON TRACK/);
    await shot('02-on-track');
    // "100%" is the widest the number gets.
    await expect(stage.locator('.np-mc__ready-value')).toHaveText('100%');
    expect(await percentInsideRing(stage)).toBe(true);
  });

  await test.step('the chaos takeover and the open round', async () => {
    await advance(stage, 20_000);
    await key(stage, 'c');
    await advance(stage, 400);
    // The slam-in is a CSS animation on real time, not the fake clock: let it finish.
    await stage.waitForTimeout(900);
    await shot('03-chaos-takeover');
    for (let i = 0; i < 40 && (await round.count()) === 0; i++) await advance(stage, 500);
    await expect(round).toBeVisible();
    await advance(stage, 5000);
    await shot('04-open-round');
    // "Played by ..." is its own line under the title, whole.
    const lines = await stage.evaluate(() => {
      const title = document.querySelector('.np-round__title')?.getBoundingClientRect();
      const by = document.querySelector('.np-round__by')?.getBoundingClientRect();
      return title && by ? { gap: by.top - title.bottom, lines: Math.round(by.height / 20) } : null;
    });
    expect(lines).not.toBeNull();
    expect(lines?.gap).toBeGreaterThanOrEqual(-1);
    expect(lines?.lines).toBe(1);
    expect(await overflowing(stage, '.np-round, .np-round *, .np-explain')).toEqual([]);
    expect(await percentInsideRing(stage)).toBe(true);
  });

  await test.step('too slow', async () => {
    for (let i = 0; i < 40 && (await round.getAttribute('data-phase')) !== 'tooSlow'; i++) {
      await advance(stage, 500);
    }
    await expect(round).toHaveAttribute('data-phase', 'tooSlow');
    await advance(stage, 1000);
    await shot('05-too-slow');
  });

  await test.step('the round closes missed: only the room fixes', async () => {
    for (let i = 0; i < 80 && (await round.count()) > 0; i++) await advance(stage, 500);
    await expect(stage.locator('.np-moment')).toContainText('Missed');
    await shot('06-missed-first');
  });

  await test.step('a missed round', async () => {
    await advance(stage, 8000);
    await key(stage, 'c');
    for (let i = 0; i < 60 && (await round.count()) === 0; i++) await advance(stage, 500);
    for (let i = 0; i < 80 && (await round.count()) > 0; i++) await advance(stage, 500);
    await expect(stage.locator('.np-moment')).toContainText('Missed');
    await shot('07-missed-moment');
    await advance(stage, 5500);
    await expect(stage.locator('.np-moment')).toHaveCount(0);
    await shot('08-missed-after');
    expect(await overflowing(stage, '.np-mc__banners, .np-mc__banners *, .np-mc__story *')).toEqual(
      [],
    );
  });

  await test.step('Christmas Eve and the finale', async () => {
    await key(stage, '3');
    const launch = stage.getByRole('button', { name: /LAUNCH THE SLEIGH/ });
    for (let i = 0; i < 80 && (await launch.count()) === 0; i++) await advance(stage, 500);
    await advance(stage, 500);
    await shot('09-christmas-eve');
    await key(stage, 'l');
    await advance(stage, 20_000);
    await shot('10-flight');
    const finale = stage.locator('.np-finale');
    for (let i = 0; i < 200 && (await finale.count()) === 0; i++) await advance(stage, 1000);
    await advance(stage, 3000);
    await shot('11-finale');
  });
});
