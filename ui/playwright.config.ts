import { defineConfig, devices } from "@playwright/test";

const size = { width: 1440, height: 900 };

export default defineConfig({
  testDir: "e2e",
  // Beside the other caches, where git and the linter do not look.
  outputDir: "node_modules/.cache/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: size } },
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: size, deviceScaleFactor: 1 } },
  ],
});
