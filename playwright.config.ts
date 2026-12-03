import { defineConfig } from "@playwright/test"
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  // Several specs build a whole site with Vite; on a two-core CI runner, parallel builds starve each other past their timeouts.
  workers: process.env.CI ? 1 : undefined,
  use: {
    browserName: "chromium",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    launchOptions: {
      executablePath: process.env.PLAYWRIGHT_EXECUTABLE,
      args: process.env.PLAYWRIGHT_SINGLE_PROCESS
        ? ["--single-process", "--disable-crash-reporter"]
        : [],
    },
  },
})
