import { defineConfig } from '@playwright/test';

/** The built site, served the way a deployment serves it, on a port of its own (E2E_PORT, so parallel clones do not collide). */
const PORT = Number(process.env['E2E_PORT'] ?? 4179);

export default defineConfig({
  testDir: 'e2e',
  // The golden path is one show; the budget is the issue's 60 seconds, so a slow run fails loudly.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: 'retain-on-failure',
  },
  webServer: {
    // `npm run e2e` builds first. With no cloud project the site runs on the Local room adapter.
    command: `vite preview --port ${String(PORT)} --strictPort`,
    url: `http://localhost:${String(PORT)}/stage`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
