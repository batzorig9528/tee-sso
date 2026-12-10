import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against the real stack: `docker compose up -d`, `pnpm db:migrate && pnpm db:seed`,
 * `pnpm dev`, then `pnpm test:e2e`. Uses the DEV-ONLY users from the dev realm.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    locale: 'mn-MN',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
});
