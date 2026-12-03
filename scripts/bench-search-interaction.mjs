import { chromium } from "@playwright/test"
import { serve } from "./bench-static-server.mjs"

const [baseline, candidate, count = "3", expectedResult = "List components › Parameters"] =
  process.argv.slice(2)
const pairs = Number(count)
if (!baseline || !candidate || !Number.isSafeInteger(pairs) || pairs < 1)
  throw new Error(
    "Usage: node scripts/bench-search-interaction.mjs <baseline-site> <candidate-site> [pairs] [first-result-prefix]",
  )

const before = await serve(baseline)
const after = await serve(candidate)
const origins = { baseline: before.origin, candidate: after.origin }
let browser
try {
  browser = await chromium.launch()
  const query = "filter components by framework"
  const results = []
  for (let trial = 0; trial < pairs; trial++) {
    for (const label of trial % 2 ? ["candidate", "baseline"] : ["baseline", "candidate"]) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
      const p = await context.newPage()
      const devtools = await context.newCDPSession(p)
      await devtools.send("Network.enable")
      await devtools.send("Network.setCacheDisabled", { cacheDisabled: true })
      await devtools.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 150,
        downloadThroughput: 200000,
        uploadThroughput: 93750,
      })
      await devtools.send("Emulation.setCPUThrottlingRate", { rate: 4 })
      const base = origins[label]
      await p.goto(base + "/guide/getting-started/", { waitUntil: "networkidle", timeout: 20000 })
      await p.locator("[data-docs-search] button").first().waitFor()
      const first = await p.evaluate(() => {
        window.probe = { inputs: [] }
        document.addEventListener(
          "keydown",
          (e) => {
            if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))
              window.probe.start = performance.now()
          },
          { capture: true },
        )
        document.addEventListener(
          "input",
          (e) => {
            if (e.target.matches("[data-slot=command-input]"))
              window.probe.inputs.push({
                value: e.target.value,
                elapsed: performance.now() - window.probe.start,
              })
          },
          { capture: true },
        )
        return performance
          .getEntriesByType("resource")
          .filter((r) => r.name.endsWith(".js"))
          .reduce(
            ({ raw, wire }, r) => ({
              raw: raw + r.decodedBodySize,
              wire: wire + r.encodedBodySize,
            }),
            { raw: 0, wire: 0 },
          )
      })
      await p.keyboard.press("ControlOrMeta+k")
      await p.keyboard.type(query, { delay: 4 })
      const firstHit = p.getByRole("option").first()
      const appeared = await firstHit.waitFor({ timeout: 8000 }).then(
        () => true,
        () => false,
      )
      const state = await p.evaluate(() => ({
        input: document.querySelector("[data-slot=command-input]")?.value,
        first: document.querySelector("[role=option]")?.textContent,
        ms: Math.round(performance.now() - window.probe.start),
        chars: window.probe.inputs.length,
        firstInput: Math.round(window.probe.inputs[0]?.elapsed),
        afterOpen: performance
          .getEntriesByType("resource")
          .filter((r) => r.startTime > window.probe.start && /\/search\/|\.js$/.test(r.name))
          .reduce((sum, r) => sum + r.encodedBodySize, 0),
        chunks: performance
          .getEntriesByType("resource")
          .filter((r) => r.startTime > window.probe.start && r.name.endsWith(".js"))
          .map((r) => new URL(r.name).pathname.split("/").at(-1)),
      }))
      results.push({ trial, label, ...first, appeared, ...state })
      await context.close()
    }
  }
  console.log(JSON.stringify(results, null, 2))
  if (
    results.some(
      (row) => !row.appeared || row.input !== query || !row.first?.startsWith(expectedResult),
    )
  )
    process.exitCode = 1
} finally {
  await browser?.close()
  before.server.close()
  after.server.close()
}
