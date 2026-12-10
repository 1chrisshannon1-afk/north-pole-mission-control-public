// The stage's worst moment (issue #150): a round open, the Head Elf's line and a notice or two showing
// at once, at the window sizes the show is likely to meet. Nothing may overlap or be clipped, the
// ring's label stays readable, and the floor lane the walkers stand on keeps its own space.
// Screenshots go to SHOT_DIR (default test-results/stage-layout).
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { WALKER_REACH } from '../src/fx/draw';

const SHOT_DIR = process.env['SHOT_DIR'] ?? 'test-results/stage-layout';
const SIZES = [
  { width: 1280, height: 720 },
  { width: 1448, height: 840 },
  { width: 1486, height: 812 },
  { width: 1920, height: 1080 },
];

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

interface Box {
  name: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** What each part of the stage occupies, and what sticks out of or is cut off inside its own box. */
async function measure(stage: Page) {
  return stage.evaluate(() => {
    const box = (name: string, el: Element | null) => {
      if (el === null) return null;
      const r = el.getBoundingClientRect();
      return { name, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const one = (sel: string) => box(sel, document.querySelector(sel));
    const all = (sel: string) =>
      Array.from(document.querySelectorAll(sel)).map((el, i) => box(`${sel}[${String(i)}]`, el));
    const parts = [
      one('.np-round'),
      one('.np-mc__ready-label'),
      one('.np-mc__ring'),
      one('.np-mc__floor'),
      one('.np-mc__strip'),
      one('.np-explain'),
      ...all('.np-mc__notice'),
    ].filter((b): b is NonNullable<typeof b> => b !== null);
    // Every box that holds text must hold it whole: a child past its parent's edge is a clip or a spill.
    const spills: string[] = [];
    for (const el of Array.from(
      document.querySelectorAll(
        '.np-round, .np-round *, .np-mc__notice, .np-explain, .np-explain *, .np-mc__gauge *',
      ),
    )) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      if (
        r.bottom > window.innerHeight + 1 ||
        r.right > window.innerWidth + 1 ||
        r.left < -1 ||
        r.top < -1
      ) {
        spills.push(`outside the window: ${el.className} ${el.textContent.slice(0, 30)}`);
      }
    }
    const card = document.querySelector('.np-round');
    const inside: string[] = [];
    if (card !== null) {
      const c = card.getBoundingClientRect();
      for (const el of Array.from(card.querySelectorAll('*'))) {
        const r = el.getBoundingClientRect();
        if (r.bottom > c.bottom + 1 || r.right > c.right + 1) inside.push(el.className);
      }
    }
    const lines = (sel: string) => {
      const el = document.querySelector(sel);
      if (el === null) return 0;
      const style = getComputedStyle(el);
      return Math.round(el.getBoundingClientRect().height / parseFloat(style.lineHeight));
    };
    return {
      parts,
      spills,
      inside,
      tapLines: lines('.np-round__prompt'),
      win: { w: window.innerWidth, h: window.innerHeight },
    };
  });
}

function intersects(a: Box, b: Box): boolean {
  return (
    a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
  );
}

/** The stage on the Local room with one phone player and a game the stage could not load a save for. */
async function startShow(context: BrowserContext, size: { width: number; height: number }) {
  const stage = await context.newPage();
  // A save the game cannot use: the notice the owner saw, which stays up for the whole show.
  await stage.addInitScript(() => {
    window.localStorage.setItem('npmc.checkpoint', '{"version":1,"state":{}}');
  });
  await stage.clock.install();
  await stage.setViewportSize(size);
  await stage.goto('/stage?seed=1224');
  const code = await stage.locator('.np-lobby__room').innerText();
  const phone = await context.newPage();
  await phone.addInitScript(() => {
    const data = new Map<string, string>();
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => data.get(k) ?? null,
        setItem: (k: string, v: string) => void data.set(k, v),
        removeItem: (k: string) => void data.delete(k),
      },
    });
  });
  await phone.goto(`/join?room=${code}`);
  await phone.getByLabel('Keep this one or type your own').fill('Pip Tinsel');
  await phone.getByRole('button', { name: 'Join' }).click();
  await expect(phone.getByRole('status')).toHaveText('Live with the stage');
  await stage.bringToFront();
  await advance(stage, 100);
  await stage.clock.pauseAt(Date.now() + 2000);
  await key(stage, ' ');
  await key(stage, '1');
  await advance(stage, 500);
  return stage;
}

/** The floor lane, which the walkers stand on, keeps its own space and is tall enough for a walker. */
async function expectFloorLaneClear(stage: Page, state: string): Promise<void> {
  const found = await stage.evaluate(() => {
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { name: el.className, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const lane = document.querySelector('.np-mc__floor');
    const others = [
      '.np-mc__top',
      '.np-mc__meta',
      '.np-mc__banners',
      '.np-mc__story',
      '.np-round',
      '.np-mc__gauge',
      '.np-mc__strip',
    ].flatMap((sel) => Array.from(document.querySelectorAll(sel)).map(rect));
    return {
      lane: lane === null ? null : rect(lane),
      others: others.filter((o) => o.right > o.left && o.bottom > o.top),
      height: window.innerHeight,
    };
  });
  expect(found.lane, `${state}: the floor lane is on the page`).not.toBeNull();
  const lane = found.lane as Box;
  expect(lane.bottom - lane.top, `${state}: a walker fits the lane`).toBeGreaterThanOrEqual(
    WALKER_REACH * found.height - 1,
  );
  for (const other of found.others) {
    expect(
      intersects(lane, other),
      `${state}: the floor lane overlaps ${other.name}: ${JSON.stringify([lane, other])}`,
    ).toBe(false);
  }
}

for (const size of SIZES) {
  test(`a round, the Head Elf's line and a notice at ${String(size.width)}x${String(size.height)}`, async ({
    context,
  }) => {
    test.setTimeout(120_000);
    const stage = await startShow(context, size);
    await advance(stage, 20_000);
    await key(stage, 'c');
    const round = stage.getByLabel('Disaster round');
    for (let i = 0; i < 40 && (await round.count()) === 0; i++) await advance(stage, 500);
    await expect(round).toBeVisible();
    await advance(stage, 3000);
    await stage.waitForTimeout(900);
    await expect(stage.locator('.np-explain')).toBeVisible();
    await expect(stage.locator('.np-mc__notice').first()).toBeVisible();
    await stage.screenshot({
      path: `${SHOT_DIR}/worst-${String(size.width)}x${String(size.height)}.png`,
    });

    // The screenshots above are the stage as designed. A machine without its fonts draws the widest common
    // system face instead (CI does), so the check runs on that as well: nothing may wrap into a neighbour.
    await stage.addStyleTag({
      content: "* { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }",
    });
    await advance(stage, 100);
    const m = await measure(stage);
    expect(m.parts.map((p) => p.name)).toEqual(
      expect.arrayContaining(['.np-round', '.np-mc__ring', '.np-mc__strip', '.np-mc__floor']),
    );
    for (let i = 0; i < m.parts.length; i++) {
      for (let j = i + 1; j < m.parts.length; j++) {
        const a = m.parts[i];
        const b = m.parts[j];
        if (a && b) {
          expect(intersects(a, b), `${a.name} overlaps ${b.name}: ${JSON.stringify([a, b])}`).toBe(
            false,
          );
        }
      }
    }
    expect(m.spills).toEqual([]);
    expect(m.inside).toEqual([]);
    expect(m.tapLines, 'the tap line stays on one line').toBe(1);
    // Every part sits inside the window, and the ring's label is not under anything.
    for (const p of m.parts) {
      expect(p.bottom, p.name).toBeLessThanOrEqual(m.win.h + 1);
      expect(p.right, p.name).toBeLessThanOrEqual(m.win.w + 1);
    }
    const covered = await stage.evaluate(() => {
      const label = document.querySelector('.np-mc__ready-label');
      if (label === null) return 'no label';
      const r = label.getBoundingClientRect();
      for (const [x, y] of [
        [r.left + 2, r.top + r.height / 2],
        [r.left + r.width / 2, r.top + r.height / 2],
        [r.right - 2, r.top + r.height / 2],
      ] as const) {
        const top = document.elementFromPoint(x, y);
        if (top !== null && !label.contains(top)) return top.className;
      }
      return null;
    });
    expect(covered, 'nothing lies over CHRISTMAS READINESS').toBeNull();
    await expectFloorLaneClear(stage, 'round open');
  });
}

test('the floor lane stays its own space in every stage state', async ({ context }) => {
  test.setTimeout(180_000);
  const stage = await startShow(context, { width: 1280, height: 720 });
  const round = stage.getByLabel('Disaster round');
  await expectFloorLaneClear(stage, 'calm');

  await advance(stage, 20_000);
  await key(stage, 'c');
  for (let i = 0; i < 40 && (await round.count()) === 0; i++) await advance(stage, 500);
  await expect(round).toBeVisible();
  // The takeover's shake and slam-in are on real time too: let them finish before measuring.
  await advance(stage, 6000);
  await stage.waitForTimeout(900);
  await expectFloorLaneClear(stage, 'round open');

  // Only the room fixes a round; with nobody tapping it times out and closes missed.
  for (let i = 0; i < 80 && (await round.count()) > 0; i++) await advance(stage, 500);
  await expect(stage.locator('.np-moment')).toBeVisible();
  await expectFloorLaneClear(stage, 'after a missed round');

  await advance(stage, 8000);
  await key(stage, 'c');
  for (let i = 0; i < 60 && (await round.count()) === 0; i++) await advance(stage, 500);
  for (let i = 0; i < 80 && (await round.count()) > 0; i++) await advance(stage, 500);
  await expect(stage.locator('.np-moment')).toContainText('Missed');
  await stage.screenshot({ path: `${SHOT_DIR}/state-missed.png` });
  await expectFloorLaneClear(stage, 'missed');
});
