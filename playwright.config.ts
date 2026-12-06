import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const TEST_DB = "postgresql://clinic:clinic@localhost:5432/clinic_test";

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false, // tests share one seeded database
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Optional: use a locally installed Chromium instead of the one Playwright downloads.
        launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH || undefined },
      },
    },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    // /login needs no database, so it is ready before the global setup has migrated and seeded.
    url: `http://localhost:${PORT}/login`,
    timeout: 240_000,
    reuseExistingServer: !process.env.CI,
    env: {
      DATABASE_URL: process.env.DATABASE_URL_E2E ?? TEST_DB,
      SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e-0123",
      CLINIC_TIMEZONE: "Asia/Beirut",
      NEXT_PUBLIC_CLINIC_NAME: "Cedar Family Clinic",
    },
  },
});
