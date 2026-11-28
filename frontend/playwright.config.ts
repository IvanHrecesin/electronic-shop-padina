import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against a running stack (API on :4000, web on :5173).
 * Start both with `npm run dev` from the repository root first.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  // Tests share one user account and one test changes its saved language - run serially.
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    locale: 'sr-Latn-RS',
    timezoneId: 'Europe/Belgrade',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 820, height: 1180 } }, grep: /@responsive/ },
  ],
});
