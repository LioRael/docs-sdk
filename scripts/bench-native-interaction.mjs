import { chromium } from "@playwright/test"
import { gzipSync } from "node:zlib"
import { serve } from "./bench-static-server.mjs"

const [site, react, next, count = "5"] = process.argv.slice(2)
const samples = Number(count)
if (!site || !react || !next || !Number.isSafeInteger(samples) || samples < 1)
  throw new Error(
    "Usage: node scripts/bench-native-interaction.mjs <solid-site-output> <react-origin> <next-origin> [samples]",
  )

const solid = await serve(site)
const targets = [
  ["solid", solid.origin, "/guide/introduction/"],
  ["react", react, "/guide/introduction/"],
  ["next", next, "/guide/introduction"],
]
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE || undefined,
  })
  for (let trial = 0; trial < samples; trial++) {
    const offset = trial % targets.length
    for (const [host, origin, route] of [...targets.slice(offset), ...targets.slice(0, offset)]) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      try {
        await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin })
        const page = await context.newPage()
        page.setDefaultTimeout(12_000)
        await page.addInitScript(() => {
          const measurements = { lcp: null, longestInteraction: null }
          window.docsBenchmarkPaint = measurements
          if (PerformanceObserver.supportedEntryTypes.includes("largest-contentful-paint")) {
            new PerformanceObserver((list) => {
              const entry = list.getEntries().at(-1)
              if (entry) measurements.lcp = entry.startTime
            }).observe({ type: "largest-contentful-paint", buffered: true })
          }
          if (PerformanceObserver.supportedEntryTypes.includes("event")) {
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries())
                if (entry.interactionId)
                  measurements.longestInteraction = Math.max(
                    measurements.longestInteraction ?? 0,
                    entry.duration,
                  )
            }).observe({ type: "event", buffered: true, durationThreshold: 16 })
          }
        })
        const protocol = await context.newCDPSession(page)
        await protocol.send("Network.enable")
        await protocol.send("Network.setCacheDisabled", { cacheDisabled: true })
        await protocol.send("Network.emulateNetworkConditions", {
          offline: false,
          latency: 25,
          downloadThroughput: 1_000_000,
          uploadThroughput: 500_000,
        })
        await protocol.send("Emulation.setCPUThrottlingRate", { rate: 4 })

        /** @type {Map<string, import("@playwright/test").Response>} */
        const scripts = new Map()
        const collect = (response) => {
          const path = new URL(response.url())
          if (path.origin === origin && path.pathname.endsWith(".js"))
            scripts.set(response.url(), response)
        }
        page.on("response", collect)
        const opened = performance.now()
        const document = await page.goto(origin + route)
        await page.getByRole("button", { name: /^Copy(?: code)?$/ }).press("Enter")
        await page.getByRole("button", { name: "Copied", exact: true }).waitFor()
        const copyMs = Math.round(performance.now() - opened)
        page.off("response", collect)
        const clipboard = await page.evaluate(() => navigator.clipboard.readText())
        if (clipboard !== "npm install example" && clipboard !== "npm install example\n")
          throw new Error("The copy control returned unexpected content.")
        const timing = await page.evaluate(() => {
          const navigation = performance.getEntriesByType("navigation")[0]
          const { lcp, longestInteraction } = /** @type {Window & {
            docsBenchmarkPaint: { lcp: number | null, longestInteraction: number }
          }} */ (window).docsBenchmarkPaint
          return {
            dclMs: Math.round(navigation.domContentLoadedEventEnd),
            ttfbMs: Math.round(navigation.responseStart - navigation.requestStart),
            lcpMs: lcp === null ? null : Math.round(lcp),
            longestObservedInteractionMs: longestInteraction,
          }
        })
        const initialJS = await Promise.all(
          [...scripts.values()].map((response) => response.body()),
        )
        const scriptGzip = initialJS.reduce((total, body) => total + gzipSync(body).length, 0)
        const sidebarLinks = await page.locator(".sidebar a").count()
        const htmlGzip = gzipSync(await document.body()).length

        const link = page.locator(".sidebar a[href*='/guide/writing']").first()
        await link.waitFor()
        const selected = performance.now()
        await link.click()
        await page.getByRole("heading", { level: 1, name: "Writing pages" }).waitFor()
        const navigationMs = Math.round(performance.now() - selected)
        console.log(
          JSON.stringify({
            host,
            trial,
            ...timing,
            copyMs,
            navigationMs,
            scriptGzip,
            sidebarLinks,
            htmlGzip,
          }),
        )
      } finally {
        await context.close()
      }
    }
  }
} finally {
  await browser?.close()
  solid.server.close()
}
