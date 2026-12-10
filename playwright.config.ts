import { defineConfig } from "@playwright/test"

const official = /(?:^|[\\/])official-[^\\/]+\.spec\.ts$/
const playground = /(?:^|[\\/])site\.spec\.ts$/
const lane = process.env.DOCS_BROWSER_LANE
if (lane !== undefined && !["official", "published", "integration"].includes(lane)) {
  throw new Error("Invalid DOCS_BROWSER_LANE: " + lane)
}
const published = lane === "official" || lane === "published"

export default defineConfig({
  testDir: "tests",
  testMatch:
    lane === "official" ? official : lane === "published" ? [official, playground] : "*.spec.ts",
  testIgnore: lane === "integration" ? [official, playground] : undefined,
  // Only the isolated publication lanes can use two workers: integration specs can build Vite
  // and native framework projects, and concurrent builds starve a two-core runner.
  workers: process.env.CI ? (published ? 2 : 1) : undefined,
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
