// The Head Elf is an advisor (issue #159), run by a machine: a stage on the Local room, a disaster
// left to time out, then F with no round open, then the Head Elf's plan, which fixes nothing: only
// the room does. Time is the stage's fake clock.
import { expect, test, type Page } from '@playwright/test';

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

async function skip(stage: Page, ms: number): Promise<void> {
  for (let left = ms; left > 0; left -= 1000) {
    await stage.clock.runFor(Math.min(1000, left));
    await settle(stage);
  }
}

/** A key on the stage laptop: the page is clicked first, as a presenter's click unlocks its keys. */
async function key(stage: Page, name: string): Promise<void> {
  await stage.bringToFront();
  await stage.mouse.click(1, 1);
  await stage.keyboard.press(name);
}

test('F with no round open opens the Head Elf, and its plan is advice that leaves the stage red', async ({
  context,
}) => {
  test.setTimeout(90_000);
  const stage = await context.newPage();
  await stage.clock.install();
  await stage.addInitScript(() => {
    window.requestAnimationFrame = () => 0;
  });
  await stage.goto('/stage?seed=1224');
  const tag = stage.locator('.np-mc__tag');
  const round = stage.getByLabel('Disaster round');
  const panel = stage.getByRole('dialog', { name: 'Ask the Head Elf' });

  // The stage's keys are listening a moment after the page loads.
  await stage.waitForTimeout(1500);
  await stage.clock.pauseAt(Date.now() + 2000);
  await key(stage, ' ');
  await expect(tag).toBeVisible();
  await key(stage, '1');

  await test.step('a disaster is left to time out and the stage is red', async () => {
    await skip(stage, 5_000);
    await key(stage, 'c');
    for (let i = 0; i < 30 && (await round.count()) === 0; i++) await skip(stage, 1000);
    await expect(round).toBeVisible();
    await skip(stage, 33_000);
    await expect(round).toHaveCount(0);
    await expect(tag).toHaveText(/DISASTER/);
  });

  await test.step('F with no round open opens the Head Elf panel, and its plan is only advice: the stage stays red', async () => {
    await key(stage, 'f');
    await skip(stage, 500);
    await expect(panel).toBeVisible();
    await expect(panel.getByText(/could not answer/)).toHaveCount(0);
    await panel
      .getByRole('button', { name: /Fix it/ })
      .first()
      .click();
    await skip(stage, 1000);
    await expect(panel.getByLabel('Plan card')).toBeVisible();
    await expect(panel.getByText(/could not answer/)).toHaveCount(0);
    // With no disaster open there is nothing to accept the plan for: the button says so and is off.
    await expect(
      panel.getByRole('button', { name: /Ask during a disaster to accept a plan/ }),
    ).toBeDisabled();
    await expect(panel.getByRole('button', { name: /Approve/ })).toHaveCount(0);
    await skip(stage, 8_000);
    await expect(tag).toHaveText(/DISASTER/);
  });

  await test.step('Escape closes the panel', async () => {
    await key(stage, 'Escape');
    await skip(stage, 500);
    await expect(panel).toHaveCount(0);
  });

  await test.step('F opens the panel again, and F again closes it', async () => {
    await key(stage, 'f');
    await skip(stage, 500);
    await expect(panel).toBeVisible();
    await key(stage, 'f');
    await skip(stage, 500);
    await expect(panel).toHaveCount(0);
  });
});
