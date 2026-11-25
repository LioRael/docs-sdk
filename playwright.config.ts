import { defineConfig } from "@playwright/test"
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  use: { browserName: "chromium", channel: process.env.PLAYWRIGHT_CHANNEL || undefined, launchOptions: { executablePath: process.env.PLAYWRIGHT_EXECUTABLE, args: process.env.PLAYWRIGHT_SINGLE_PROCESS ? ["--single-process", "--disable-crash-reporter"] : [] } },
})
