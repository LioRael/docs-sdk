import { chromium } from "@playwright/test"
import { readFile } from "node:fs/promises"
import { serve } from "./bench-static-server.mjs"

const [config, sampleCount = "7"] = process.argv.slice(2)
const samples = Number(sampleCount)
if (!config || !Number.isSafeInteger(samples) || samples < 1)
  throw new Error("Usage: node scripts/bench-island-resources.mjs <targets.json> [samples]")

const definitions = JSON.parse(await readFile(config, "utf8"))
const networks = [
  { name: "fast", latency: 20, throughput: 5_000_000, cpu: 1 },
  { name: "slow", latency: 140, throughput: 220_000, cpu: 4 },
  { name: "save-data", latency: 140, throughput: 220_000, cpu: 4, saveData: true },
].filter(
  (network) =>
    !process.env.ISLAND_BENCH_NETWORKS ||
    process.env.ISLAND_BENCH_NETWORKS.split(",").includes(network.name),
)
if (networks.length === 0)
  throw new Error("Select fast, slow or save-data in ISLAND_BENCH_NETWORKS")
const launch = { executablePath: process.env.PLAYWRIGHT_EXECUTABLE || undefined }
const browser = await chromium.launch(launch)
const servers = []
try {
  const targets = []
  for (const target of definitions) {
    if (target.origin) {
      targets.push(target)
      continue
    }
    const { server, origin } = await serve(target.directory, {
      cacheControl: (path) => (path.startsWith("/assets/") ? "public, max-age=3600" : "no-cache"),
    })
    servers.push(server)
    targets.push({ ...target, origin })
  }
  for (let trial = 0; trial < samples; trial++) {
    const ordered = trial % 2 === 0 ? targets : [...targets].reverse()
    for (const network of networks)
      for (const target of ordered)
        for (const scenario of target.scenarios)
          await measurePair({ target, network, scenario, trial })
  }
} finally {
  await browser.close()
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))))
}

async function measurePair({ target, network, scenario, trial }) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...(network.saveData && { extraHTTPHeaders: { "Save-Data": "on" } }),
  })
  let phase
  const requests = new Map()
  const pageErrors = []
  try {
    const page = await context.newPage()
    const cdp = await context.newCDPSession(page)
    await cdp.send("Network.enable")
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: network.latency,
      downloadThroughput: network.throughput,
      uploadThroughput: network.throughput / 2,
    })
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: network.cpu })
    await page.addInitScript(({ saveData, latency }) => {
      if (navigator.connection) {
        Object.defineProperty(navigator.connection, "effectiveType", {
          get: () => (latency > 100 ? "3g" : "4g"),
        })
        if (saveData) Object.defineProperty(navigator.connection, "saveData", { get: () => true })
      }
      performance.setResourceTimingBufferSize(3000)
      const metrics = { lcp: null, cls: 0, interactionMs: null }
      window.islandBenchmark = metrics
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) metrics.lcp = entry.startTime
      }).observe({ type: "largest-contentful-paint", buffered: true })
      let clusterStart = 0
      let previous = 0
      let cls = 0
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.hadRecentInput) continue
          if (entry.startTime - previous > 1000 || entry.startTime - clusterStart > 5000) {
            clusterStart = entry.startTime
            cls = 0
          }
          previous = entry.startTime
          cls += entry.value
          metrics.cls = Math.max(metrics.cls, cls)
        }
      }).observe({ type: "layout-shift", buffered: true })
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries())
          if (entry.interactionId)
            metrics.interactionMs = Math.max(metrics.interactionMs ?? 0, entry.duration)
      }).observe({ type: "event", buffered: true, durationThreshold: 16 })
    }, network)
    page.on("pageerror", (error) => pageErrors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") pageErrors.push(message.text())
    })
    page.setDefaultTimeout(30_000)
    cdp.on("Network.requestWillBeSent", ({ requestId, request, timestamp, type, initiator }) =>
      requests.set(requestId, {
        url: request.url,
        start: timestamp * 1000,
        type,
        initiator: initiator.type,
      }),
    )
    cdp.on("Network.requestServedFromCache", ({ requestId }) => {
      const request = requests.get(requestId)
      if (request) request.cache = true
    })
    cdp.on("Network.responseReceived", ({ requestId, response, type }) => {
      const request = requests.get(requestId)
      if (request)
        Object.assign(request, {
          type,
          status: response.status,
          cache: Boolean(request.cache || response.fromDiskCache),
        })
    })
    cdp.on("Network.loadingFinished", ({ requestId, timestamp, encodedDataLength }) => {
      const request = requests.get(requestId)
      if (request) Object.assign(request, { end: timestamp * 1000, transferred: encodedDataLength })
    })
    cdp.on("Network.loadingFailed", ({ requestId, errorText }) => {
      const request = requests.get(requestId)
      if (request) request.error = errorText
    })

    for (const cache of ["cold", "warm"]) {
      phase = cache
      requests.clear()
      pageErrors.length = 0
      const response = await page.goto(new URL(scenario.path, target.origin).href, {
        waitUntil: "domcontentloaded",
      })
      if (!response?.ok())
        throw new Error(`${target.label} ${scenario.path}: ${response?.status()}`)
      await page.getByRole("heading", { level: 1, name: scenario.heading, exact: true }).waitFor()
      await page.waitForTimeout(650)
      const activation = []
      for (const action of scenario.actions ?? []) {
        if (action.tab) await page.getByRole("tab", { name: action.tab, exact: true }).click()
        const trigger = page.getByRole("button", { name: action.trigger, exact: true }).first()
        const mounted = page.getByRole("button", { name: action.mounted, exact: true }).first()
        await trigger.scrollIntoViewIfNeeded()
        if (!action.serverPreview && (await mounted.isVisible()))
          throw new Error(`${target.label}: island mounted before interacting`)
        if (action.intent !== false) {
          await trigger.hover()
          await page.waitForTimeout(450)
          if (!action.serverPreview && (await mounted.isVisible()))
            throw new Error(`${target.label}: preloading mounted the island`)
        }
        await page.evaluate(() => performance.mark("docs-island-before-click"))
        const actionResult = await trigger.evaluate((button) => {
          const island = button.closest("[data-docs-island],[data-docs-example]")
          if (!island) return false
          button.addEventListener(
            "click",
            () => {
              performance.mark("docs-island-click")
              const observer = new MutationObserver(() => {
                if (island.hasAttribute("data-docs-mounted") || !island.contains(button)) {
                  performance.mark("docs-island-mounted")
                  observer.disconnect()
                }
              })
              observer.observe(island, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ["data-docs-mounted"],
              })
            },
            { once: true },
          )
          return true
        })
        await trigger.click()
        await mounted.waitFor()
        if (actionResult)
          await page.waitForFunction(
            () =>
              performance.getEntriesByName("docs-island-mounted").length >=
              performance.getEntriesByName("docs-island-click").length,
          )
        const timing = await page.evaluate((monitored) => {
          const last = (name) => performance.getEntriesByName(name).at(-1)?.startTime
          const before = last("docs-island-before-click")
          const click = monitored ? (last("docs-island-click") ?? before) : before
          const mountedAt = monitored
            ? (last("docs-island-mounted") ?? performance.now())
            : performance.now()
          return { start: click, end: mountedAt, ms: mountedAt - click }
        }, actionResult)
        activation.push({ ...timing, trigger: action.trigger, observedMount: actionResult })
      }
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      const timing = await page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0]
        return {
          ...window.islandBenchmark,
          fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null,
          resources: performance.getEntriesByType("resource").map((entry) => ({
            path: entry.name,
            initiator: entry.initiatorType,
            start: entry.startTime,
            end: entry.responseEnd,
            transferred: entry.transferSize,
            encodedBytes: entry.encodedBodySize,
            decodedBytes: entry.decodedBodySize,
          })),
          dcl: nav.domContentLoadedEventEnd,
          sampledAt: performance.now(),
          marks: performance
            .getEntriesByType("mark")
            .filter((entry) => entry.name.startsWith("docs"))
            .map((entry) => [entry.name, entry.startTime]),
        }
      })
      const paths = new Map(timing.resources.map(({ path, ...resource }) => [path, resource]))
      const cutoff = activation[0]?.start ?? timing.sampledAt
      const bytes = {
        initialScript: 0,
        initialStyle: 0,
        initialDocument: 0,
        script: 0,
        style: 0,
        speculative: 0,
        speculativeUnused: 0,
      }
      const hints = await page
        .locator('link[rel="modulepreload"], link[rel="preload"], link[rel="prefetch"]')
        .evaluateAll((nodes) =>
          nodes.map((node) => ({
            rel: node.rel,
            as: node.as,
            path: node.href,
            island:
              node.hasAttribute("data-docs-island-hint") ||
              new URL(node.href).pathname.startsWith("/resource-assets/"),
          })),
        )
      const hinted = new Set(hints.filter((hint) => hint.island).map((hint) => hint.path))
      const waterfall = [...requests.values()]
      const start = waterfall[0]?.start ?? 0
      for (const request of waterfall) {
        request.start -= start
        if (request.end !== undefined) request.end -= start
        const sent = request.transferred ?? 0
        if (request.type === "Script") bytes.script += sent
        if (request.type === "Stylesheet") bytes.style += sent
        if ((paths.get(request.url)?.start ?? request.start) >= cutoff) continue
        if (request.type === "Script") bytes.initialScript += sent
        if (request.type === "Stylesheet") bytes.initialStyle += sent
        if (request.type === "Document") bytes.initialDocument += sent
        if (hinted.has(request.url)) {
          bytes.speculative += sent
          // On a reading-only run every explicit module or page hint is unused by the benchmark user.
          // Activated runs require an evaluation trace to distinguish resource reuse from speculation.
          if (!activation.length) bytes.speculativeUnused += sent
        }
      }
      let navigationMs = null
      let navigationWaterfall
      if (scenario.next) {
        const link = (
          scenario.next.selector
            ? page.locator(scenario.next.selector)
            : page.getByRole("link", { name: scenario.next.link, exact: true })
        ).last()
        const earlierRequests = new Set(requests.keys())
        const phaseStart = await page.evaluate(() => performance.now())
        await link.hover()
        await page.waitForTimeout(450)
        const clickAt = await page.evaluate(() => performance.now())
        const selectedAt = performance.now()
        await link.click()
        await page
          .getByRole("heading", { level: 1, name: scenario.next.heading, exact: true })
          .waitFor()
        navigationMs = performance.now() - selectedAt
        navigationWaterfall = {
          phaseStart,
          clickAt,
          requests: [...requests]
            .filter(([id]) => !earlierRequests.has(id))
            .map(([, request]) => ({
              ...request,
              start: request.start - start,
              ...(request.end !== undefined && { end: request.end - start }),
            })),
        }
      }
      if (pageErrors.length)
        throw new Error(`${target.label} ${scenario.path}: ${pageErrors.join("; ")}`)
      console.log(
        JSON.stringify({
          target: target.label,
          trial,
          path: scenario.path,
          scenario: scenario.name,
          network: network.name,
          cache,
          browser: browser.version(),
          bytes,
          activation,
          navigationMs,
          hints,
          ...timing,
          waterfall,
          navigationWaterfall,
        }),
      )
    }
  } catch (error) {
    const failed = [...requests.values()].filter(
      (request) => request.error || request.status >= 400,
    )
    throw new Error(
      `${target.label} ${scenario.name} ${network.name} ${phase}: ${JSON.stringify({ pageErrors, failed })}`,
      { cause: error },
    )
  } finally {
    await context.close()
  }
}
