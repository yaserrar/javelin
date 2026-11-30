import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against the static export (`npm run build`, then `serve out`), never
// against `next dev`. One worker: one browser at a time on a 16 GB machine.
const PORT = Number(process.env.E2E_PORT ?? 3661);
// A Java runner of its own for the "Edit & run" tests (not the owner's 3662), accepting only the
// e2e site. Tests point the page at it with `window.__JAVELIN_RUNNER_URL__`, so the same static
// build serves both the tests and real use.
export const RUNNER_PORT = Number(process.env.E2E_RUNNER_PORT ?? 3663);

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  timeout: 60_000,
  expect: { timeout: 7_000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: `npx serve out -l tcp://127.0.0.1:${PORT} --no-port-switching`,
      url: `http://127.0.0.1:${PORT}/`,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
    },
    {
      command: 'node scripts/runner.mjs',
      // The runner answers 403 without an Origin header, which Playwright counts as "up".
      url: `http://127.0.0.1:${RUNNER_PORT}/health`,
      env: {
        RUNNER_PORT: String(RUNNER_PORT),
        RUNNER_ORIGINS: `http://127.0.0.1:${PORT},http://localhost:${PORT}`,
        RUNNER_TIMEOUT_MS: '3000',
      },
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
