import { defineConfig, devices } from "@playwright/test";

const port = 3201;

export default defineConfig({
  testDir: "tests/e2e",
  globalTeardown: "./tests/e2e/clean-up.ts",
  forbidOnly: Boolean(process.env.CI),
  // No retries on purpose. See docs/testing-strategy.md section 6.
  retries: 0,
  // Each test runs several browsers. More at once starves an ordinary laptop.
  workers: process.env.CI ? 2 : 3,
  timeout: 60_000,
  // Room to start on a busy computer. Tests about speed set their own limits.
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [
    {
      name: "android",
      use: { ...devices["Pixel 7"] },
      testIgnore: /(tv|player|admin)/,
    },
    {
      name: "iphone",
      use: { ...devices["iPhone 15"] },
      testIgnore: /(tv|player|admin)/,
    },
    {
      name: "tv",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1920, height: 1080 },
      },
      testMatch: /(tv|player|admin)/,
    },
  ],
  webServer: {
    // Tests run against the production build. Run `pnpm build` first.
    command: `pnpm exec next start -p ${port}`,
    port,
    reuseExistingServer: false,
  },
});
