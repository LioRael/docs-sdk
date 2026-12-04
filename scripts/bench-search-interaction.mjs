import { chromium } from "@playwright/test"
import { serve } from "./bench-static-server.mjs"

const [
  baseline,
  candidate,
  count = "3",
  expectedResult = "List components › Parameters",
  phase = "settled",
] = process.argv.slice(2)
const pairs = Number(count)
if (
  !baseline ||
  !candidate ||
  !Number.isSafeInteger(pairs) ||
  pairs < 1 ||
  !["settled", "first-control", "first-enabled"].includes(phase)
)
  throw new Error(
    "Usage: node scripts/bench-search-interaction.mjs <baseline-site> <candidate-site> [pairs] [first-result-prefix] [settled|first-control|first-enabled]",
  )

const before = await serve(baseline)
const after = await serve(candidate)
const origins = { baseline: before.origin, candidate: after.origin }
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_EXECUTABLE || undefined,
  })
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
      await p.goto(base + "/guide/getting-started/", {
        waitUntil: phase === "settled" ? "networkidle" : "domcontentloaded",
        timeout: 20000,
      })
      const trigger = phase === "first-enabled" ? "button:not([disabled])" : "button"
      await p.locator(`[data-docs-search] ${trigger}`).first().waitFor()
      const first = await p.evaluate(
        ({ query, expectedResult }) => {
          window.probe = { inputs: [], ready: performance.now() }
          const observer = new MutationObserver(() => {
            if (
              !window.probe.start ||
              window.probe.inputs.at(-1)?.value !== query ||
              window.probe.firstResult
            )
              return
            const option = document.querySelector("[role=option]")
            if (!option?.getClientRects().length || !option.textContent?.startsWith(expectedResult))
              return
            window.probe.firstResult = performance.now() - window.probe.start
            observer.disconnect()
          })
          observer.observe(document.body, { childList: true, subtree: true, characterData: true })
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
        },
        { query, expectedResult },
      )
      await p.keyboard.press("ControlOrMeta+k")
      await p.keyboard.type(query, { delay: 4 })
      const appeared = await p
        .waitForFunction(
          (expected) => {
            const option = document.querySelector("[role=option]")
            return !!option?.getClientRects().length && option.textContent?.startsWith(expected)
          },
          expectedResult,
          { timeout: 8000 },
        )
        .then(
          () => true,
          () => false,
        )
      const state = await p.evaluate(() => ({
        input: document.querySelector("[data-slot=command-input]")?.value,
        first: document.querySelector("[role=option]")?.textContent,
        readyMs: Math.round(window.probe.ready),
        ms: Math.round(window.probe.firstResult ?? performance.now() - window.probe.start),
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
      results.push({ trial, label, phase, ...first, appeared, ...state })
      console.error(
        `${phase} ${label} ${trial + 1}/${pairs}: ${state.chars} input events, result ${appeared ? state.ms + " ms" : "missing"}`,
      )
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
