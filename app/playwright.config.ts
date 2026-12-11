import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end smoke tests against the production build.
 * Run `npm run build` first, then `npm run test:e2e`.
 * Playwright starts `next start` itself and stops it when the run ends.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/fr`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
