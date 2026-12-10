// The demo, run by a machine (issue #32): the golden path of docs/product-spec.md on the Local room
// adapter, a stage page and a phone page on the built site. Join by QR, a wish, a player's chaos card,
// Readiness drops, the Head Elf's plan accepted and carried out by the room's taps, a second disaster the presenter cannot fix, the launch, delivered, and the percentage the stage forecast at launch.
//
// Time. The stage's clock is Playwright's: paused, and moved only by `advance`. The game is a
// function of its seed and its clock, so the same steps give the same show every run (which disaster
// a card draws, what Readiness reads), and the test needs no sleeps for the game to catch up. The game
// is still played at its own speeds: 60x when nothing is on screen to watch, 1x while the disasters
// play out, because the show holds 20 seconds of calm before each round and 20 seconds at 60x is
// longer than the whole month. The phone runs on the real clock.
//
// Pages. The Local room is a BroadcastChannel, which separate browser contexts do not share, so the
// stage and the phone are two pages of one context (the phone page has a phone's viewport).
//
// If the game's content or tuning change, the card the test plays can draw another disaster: the
// assertions that name one say so, and the card number is the line to move.
// (The first draw is a function of the clock's minute, so a change of pace moves it.)
import { expect, test, type Locator, type Page } from '@playwright/test';

const PHONE = { width: 390, height: 844 };
/** The face-down card this show plays, and the disaster it draws with the seed and the steps below. */
const CARD = 1;
const FIRST_DISASTER = /Blitzen is missing/;
/** The second disaster, drawn by the CHAOS key at the point the steps below reach. */
const SECOND_DISASTER = /Viral toy craze/;

/** Lets React and the room's messages that are already queued finish, so the page shows what the clock made. */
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

/** Moves the stage's clock on by `ms`, 100 ms (one frame of the show) at a time. */
async function advance(stage: Page, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 100) {
    await stage.clock.runFor(Math.min(100, left));
    await settle(stage);
  }
}

/** Moves the stage's clock on by `ms` in one go: for the calm before a round, when nothing is asserted on the way. */
async function skip(stage: Page, ms: number): Promise<void> {
  await stage.clock.runFor(ms);
  await settle(stage);
}

/** Moves the clock on a frame at a time until `done` holds, and fails if it takes more than `limitMs` of it. */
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

/**
 * A key on the stage laptop. The stage page is brought to the front and clicked first: a page that
 * has not been clicked since the phone page had the focus drops its next key press (seen in headless
 * Chromium; the same click is what a presenter does to unlock the stage's sound).
 */
async function key(stage: Page, name: string): Promise<void> {
  await stage.bringToFront();
  await stage.mouse.click(1, 1);
  await stage.keyboard.press(name);
}

const readinessOf = async (meter: Locator): Promise<number> =>
  Number(await meter.getAttribute('aria-valuenow'));

test('the golden path, stage and phone, start to the finale', async ({ context }) => {
  // Two room fixes of 20 taps each make this the longest run: about 25 s locally and near the minute on a CI
  // runner, so it has two minutes rather than the config's one. Nothing it asserts waits longer.
  test.setTimeout(120_000);
  const stage = await context.newPage();
  await stage.clock.install();
  // The stage's animation frames are off: they only draw the globe and the effects, which this run asserts
  // nothing about, and under the fake clock drawing them is most of the run (16 s against 7 s locally, and
  // more than the minute on a CI runner). The game and everything the screen says do not wait on a frame.
  await stage.addInitScript(() => {
    window.requestAnimationFrame = () => 0;
  });
  await stage.goto('/stage?seed=1224');
  const phone = await context.newPage();
  await phone.setViewportSize(PHONE);

  const meter = stage.getByRole('meter', { name: 'Christmas Readiness' });
  // The open round's panel, which takes the alarm's place on the stage.
  const alarm = stage.getByLabel('Disaster round');
  const speed = stage.locator('.np-mc__speed');

  /** The room fixes the open round: the phone taps HELP FIX IT until the meter is full. Only the room fixes. */
  const closeRound = async (): Promise<void> => {
    // A tap clears the chaos takeover that covers the button for the first seconds.
    const takeover = phone.locator('button.np-chaos');
    if (await takeover.count()) await takeover.click();
    // A tap meant for the takeover never counts: HELP FIX IT waits half a second after it goes.
    await phone.waitForTimeout(500);
    await skip(stage, 700);
    const tap = phone.getByRole('button', { name: 'HELP FIX IT', exact: true });
    for (let i = 0; i < 20; i++) await tap.click();
    // The taps reach the stage in real time, in batches.
    await phone.waitForTimeout(500);
    await advance(stage, 300);
    await expect(alarm).toHaveCount(0);
  };

  await test.step('join by QR: the phone opens the room the stage shows', async () => {
    const room = stage.locator('.np-lobby__room');
    await expect(room).toHaveText(/^[A-Z]{4}$/);
    const code = await room.innerText();
    await expect(stage.getByLabel(/^QR code to join: .*\/join\?room=/)).toHaveAttribute(
      'aria-label',
      new RegExp(`/join\\?room=${code}$`),
    );
    await phone.goto(`/join?room=${code}`);
    const name = await phone.getByLabel('Keep this one or type your own').inputValue();
    await phone.getByRole('button', { name: 'Join' }).click();
    await expect(phone.getByRole('status')).toHaveText('Live with the stage');
    await expect(stage.locator('.np-lobby__count')).toContainText('1elf has joined');
    await expect(stage.locator('.np-lobby__names')).toContainText(name);
  });

  await test.step('the stage starts the show', async () => {
    // From here only `advance` moves the stage's clock.
    await stage.clock.pauseAt(Date.now() + 2000);
    await key(stage, 'Enter');
    await expect(meter).toBeVisible();
    // A show is held 20 seconds before its first round, so it plays at 1x from here: at 60x the
    // month would end first.
    await key(stage, '1');
    await expect(speed).toHaveText('1x');
  });

  const calm = await readinessOf(meter);
  expect(calm).toBeGreaterThan(0);

  await test.step('a wish flows in from the phone', async () => {
    await phone.getByRole('button', { name: /Make a wish/ }).click();
    await phone.getByRole('button', { name: /Drone/ }).click();
    await phone.getByRole('button', { name: 'Denver' }).click();
    await phone.getByRole('button', { name: 'Send wish' }).click();
    await expect(stage.locator('.np-mc__wishes')).toContainText('Drone for Denver');
    await expect(phone.getByText('Drone for Denver').first()).toBeVisible();
  });

  let hit = 0;
  await test.step('a chaos card lands and Readiness drops', async () => {
    // The chaos slot opens once the calm has passed.
    await skip(stage, 20_000);
    await phone.getByRole('button', { name: /Cause chaos/ }).click();
    await phone.getByRole('button', { name: `Face-down chaos card ${String(CARD)}` }).click();
    // The card crosses the room in real time; the stage's clock waits for it.
    await phone.waitForTimeout(300);
    await advanceUntil(stage, async () => (await alarm.count()) > 0, 1000, 'the card landing');
    await expect(alarm).toContainText(FIRST_DISASTER);
    await expect.poll(() => readinessOf(meter)).toBeLessThan(calm);
    hit = await readinessOf(meter);
    // The player whose card it was sees the takeover with their name on the big screen.
    await expect(phone.getByRole('alert').filter({ hasText: 'Chaos alert' })).toBeVisible();
  });

  await test.step('the presenter accepts the Head Elf plan, the room carries it out: Readiness recovers', async () => {
    await key(stage, 'h');
    const plan = stage.getByLabel('Plan card');
    await expect(plan).toBeVisible();
    await expect(plan).toHaveAttribute('data-status', 'plan');
    await expect(stage.getByRole('button', { name: /Accept the plan/ })).toBeEnabled();
    await key(stage, 'a');
    // Accepting changes nothing by itself: the round's panel says the room's taps carry the plan out.
    await expect(alarm.locator('[data-plan="accepted"]')).toContainText(
      'Your taps carry out the Head Elf’s plan',
    );
    await advance(stage, 2000);
    expect(await readinessOf(meter)).toBeLessThanOrEqual(hit);
    // The round is still open and the clock is stopped: the room fixes it, and the plan is carried out.
    await closeRound();
    await expect(stage.locator('.np-moment')).toContainText('Carried out the Head Elf’s plan');
    await expect.poll(() => readinessOf(meter)).toBeGreaterThan(hit);
  });

  await test.step('a second disaster, which only the room can fix', async () => {
    const before = await readinessOf(meter);
    await key(stage, 'c');
    // The calm before the next round passes in one go; the round then opens within a second.
    await skip(stage, 19_000);
    await advanceUntil(
      stage,
      async () => (await alarm.count()) > 0,
      3000,
      'the second disaster landing',
    );
    await expect(alarm).toContainText(SECOND_DISASTER);
    await expect.poll(() => readinessOf(meter)).toBeLessThan(before);
    const dropped = await readinessOf(meter);

    // The presenter has no way to fix it: Shift+F opens nothing and no team can be dragged. The room fixes it.
    await key(stage, 'Shift+F');
    await expect(stage.getByRole('form', { name: 'Nurse a team' })).toHaveCount(0);
    await expect(stage.locator('[draggable="true"]')).toHaveCount(0);
    await closeRound();
    await expect.poll(() => readinessOf(meter)).toBeGreaterThan(dropped);
  });

  let forecast = 0;
  await test.step('Christmas Eve: launch the sleigh', async () => {
    await key(stage, '3');
    await expect(speed).toHaveText('60x');
    const launch = stage.getByRole('button', { name: /LAUNCH THE SLEIGH/ });
    await advanceUntil(stage, async () => (await launch.count()) > 0, 10_000, 'Christmas Eve');
    // The forecast is the show's own simulation of the rest of December: the sleigh delivers what it says.
    forecast = await readinessOf(meter);
    await key(stage, 'l');
    await expect(stage.getByText('CHRISTMAS EVE')).toBeVisible();
  });

  await test.step('the phone says delivered and the stage says what it forecast', async () => {
    const finale = stage.locator('.np-finale');
    await advanceUntil(
      stage,
      async () => (await finale.count()) > 0,
      120_000,
      'the sleigh landing',
    );
    const result = `${String(forecast)}%`;
    await expect(finale.locator('.np-finale__readiness')).toContainText(result);
    const card = phone.locator('.np-finale-card');
    await expect(card).toBeVisible();
    await expect(card.locator('.np-finale-card__readiness')).toContainText(result);
    await expect(phone.getByText(/delivered/i).first()).toBeVisible();
  });
});
