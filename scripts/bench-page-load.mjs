import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { once } from "node:events"
import { createRequire } from "node:module"
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises"
import { join, resolve, sep } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { chromium } from "playwright"
import { serve } from "./bench-static-server.mjs"

const { values } = parseArgs({
  options: {
    "lighthouse-root": { type: "string" },
    output: { type: "string" },
    directory: { type: "string" },
    "compare-directory": { type: "string" },
    url: { type: "string" },
    route: { type: "string", default: "/get-started/introduction/" },
    repeats: { type: "string", default: "5" },
    device: { type: "string", multiple: true },
    cache: { type: "string", multiple: true },
    "diagnostics-only": { type: "boolean", default: false },
  },
})
const repeats = Number(values.repeats)
const devices = values.device ?? ["desktop", "mobile"]
const cacheModes = values.cache ?? ["cold", "warm"]
if (
  !values["lighthouse-root"] ||
  !values.output ||
  Boolean(values.directory) === Boolean(values.url) ||
  (values["compare-directory"] && !values.directory) ||
  !Number.isSafeInteger(repeats) ||
  repeats < 1 ||
  devices.some((device) => !["desktop", "mobile"].includes(device)) ||
  cacheModes.some((cache) => !["cold", "warm"].includes(cache))
) {
  throw new Error(
    "Pass --lighthouse-root PATH --output PATH and either --directory PATH or --url URL. " +
      "Optional flags are --compare-directory PATH --route PATH --repeats N --device desktop|mobile --cache cold|warm --diagnostics-only.",
  )
}

const lighthouseRoot = resolve(values["lighthouse-root"])
const require = createRequire(join(lighthouseRoot, "package.json"))
const { default: lighthouse } = await import(require.resolve("lighthouse"))
const { default: desktopConfig } = await import(
  pathToFileURL(join(lighthouseRoot, "core/config/lr-desktop-config.js")).href
)
const { launch } = require("puppeteer-core")
const lighthousePackage = JSON.parse(await readFile(join(lighthouseRoot, "package.json"), "utf8"))
const workerEnv = "DOCS_SDK_LIGHTHOUSE_PAIR"
const worker = process.env[workerEnv] ? JSON.parse(process.env[workerEnv]) : undefined
const targets = []
const deliveryMetrics = [
  "observedTtfbMs",
  "documentConnectionMs",
  "documentRequestToFirstByteMs",
  "documentReceiveHeadersMs",
  "blockingStylesheetsReadyMs",
]
async function addTarget(output, directory) {
  const localDirectory = directory && (await realpath(directory))
  const localOrigin = "http://127.0.0.1"
  const requested = new URL(values.route, localDirectory ? localOrigin : values.url)
  if (localDirectory && requested.origin !== localOrigin)
    throw new Error("The route of a local benchmark must be relative to its archived Site.")
  const route = requested.pathname + requested.search
  const startFile = requested.pathname.endsWith("/")
    ? requested.pathname + "index.html"
    : requested.pathname
  const localFile = localDirectory && resolve(localDirectory, "." + decodeURIComponent(startFile))
  if (localFile && !localFile.startsWith(localDirectory + sep))
    throw new Error("The benchmark route escapes the archived Site.")
  const localHtmlDigest =
    localFile &&
    createHash("sha256")
      .update(await readFile(localFile))
      .digest("hex")
  const samples = []
  const failures = []
  await mkdir(output, { recursive: true })
  try {
    const previous = JSON.parse(await readFile(join(output, "summary.json"), "utf8"))
    if (
      (localDirectory
        ? previous.localDirectory !== localDirectory ||
          previous.localHtmlDigest !== localHtmlDigest ||
          previous.route !== route
        : previous.url !== requested.href) ||
      previous.lighthouseVersion !== lighthousePackage.version
    )
      throw new Error(
        "Choose another output directory for a different endpoint, publication directory or Lighthouse version.",
      )
    samples.push(...previous.samples)
    failures.push(...(previous.failures ?? []))
  } catch (error) {
    if (error.code !== "ENOENT") throw error
  }
  const local = localDirectory
    ? await serve(localDirectory, {
        cacheControl: (path) =>
          path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      })
    : undefined
  const url = new URL(values.route, local?.origin ?? values.url).href
  targets.push(
    withWriter({ local, localDirectory, localHtmlDigest, route, url, output, samples, failures }),
  )
}

function withWriter(target) {
  return {
    ...target,
    save: (file, value) =>
      writeFile(join(target.output, file), JSON.stringify(value, null, 2) + "\n"),
  }
}

function median(samples) {
  const sorted = [...samples].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

async function bounded(task, milliseconds, label) {
  let timeout
  try {
    return await Promise.race([
      task,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error(label + " timed out")), milliseconds)
      }),
    ])
  } finally {
    clearTimeout(timeout)
  }
}

const numericAudits = {
  fcpMs: "first-contentful-paint",
  lcpMs: "largest-contentful-paint",
  speedIndexMs: "speed-index",
  tbtMs: "total-blocking-time",
  cls: "cumulative-layout-shift",
  ttfbMs: "server-response-time",
}
async function summarize({ localDirectory, localHtmlDigest, route, url, save, samples, failures }) {
  const comparisons = []
  for (const device of devices) {
    for (const cache of cacheModes) {
      const cohort = samples.filter((sample) => sample.device === device && sample.cache === cache)
      if (!cohort.length) continue
      const fields = [
        ...Object.keys(numericAudits),
        ...deliveryMetrics,
        "observedFcpMs",
        "observedLcpMs",
        "score",
        "transferBytes",
        "scriptTransferBytes",
        "styleTransferBytes",
        "fontTransferBytes",
        "requests",
      ]
      const metrics = {}
      for (const key of fields) {
        const numbers = cohort.map((sample) => sample[key]).filter(Number.isFinite)
        if (numbers.length) {
          metrics[key] = {
            median: median(numbers),
            minimum: Math.min(...numbers),
            maximum: Math.max(...numbers),
          }
        }
      }
      comparisons.push({ device, cache, count: cohort.length, metrics })
    }
  }
  await save("summary.json", {
    url,
    localDirectory,
    localHtmlDigest,
    route,
    source: localDirectory ? "local static output" : "live HTTP endpoint",
    lighthouseVersion: lighthousePackage.version,
    samples,
    comparisons,
    failures,
  })
}

async function captureDiagnostics({ url, output, save }, mode) {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ["--disable-background-networking"],
  })
  try {
    const viewport = mode === "desktop" ? { width: 1350, height: 940 } : { width: 412, height: 823 }
    const context = await browser.newContext({
      isMobile: mode === "mobile",
      deviceScaleFactor: mode === "mobile" ? 1.75 : 1,
      viewport,
      recordHar: { path: join(output, mode + ".har"), content: "omit" },
    })
    const page = await context.newPage()
    await page.coverage.startCSSCoverage()
    await page.coverage.startJSCoverage()
    const response = await page.goto(url, { waitUntil: "domcontentloaded" })
    const idleReached = await page.waitForLoadState("networkidle", { timeout: 5000 }).then(
      () => true,
      (error) => {
        if (error.name !== "TimeoutError") throw error
        return false
      },
    )
    if (!response?.ok()) throw new Error(`Diagnostic page returned ${response?.status()}: ${url}`)
    const [css, js, timing] = await Promise.all([
      page.coverage.stopCSSCoverage(),
      page.coverage.stopJSCoverage(),
      page.evaluate(() => ({
        revision: document.querySelector('meta[name="docs-build"]')?.content ?? null,
        title: document.title,
        navigation: performance.getEntriesByType("navigation").map((entry) => entry.toJSON()),
        resources: performance.getEntriesByType("resource").map((entry) => entry.toJSON()),
      })),
    ])
    await save(mode + ".coverage.json", { css, js })
    await save(mode + ".timing.json", {
      headers: await response.allHeaders(),
      idleReached,
      ...timing,
    })
    await context.close()
  } finally {
    await browser.close()
  }
}

function timingDelta(start, end) {
  return Number.isFinite(start) && start >= 0 && Number.isFinite(end) && end >= start
    ? end - start
    : undefined
}

function measureDelivery(lhr, requests, document) {
  const timing = document?.timing
  const lcpBreakdown = lhr.audits["lcp-breakdown-insight"]?.details?.items
  const subparts = lcpBreakdown?.find(({ type }) => type === "table")?.items
  const observedTtfbMs = subparts?.find(({ subpart }) => subpart === "timeToFirstByte")?.duration
  const blockingUrls = new Set(
    lhr.audits["render-blocking-insight"]?.details?.items?.map(({ url }) => url),
  )
  const blockingStylesheets = requests.filter(
    ({ resourceType, url, networkEndTime }) =>
      resourceType === "Stylesheet" && blockingUrls.has(url) && Number.isFinite(networkEndTime),
  )
  return {
    observedTtfbMs,
    documentConnectionMs: timingDelta(timing?.connectStart, timing?.connectEnd),
    documentRequestToFirstByteMs: timingDelta(timing?.sendEnd, timing?.receiveHeadersStart),
    documentReceiveHeadersMs: timingDelta(timing?.receiveHeadersStart, timing?.receiveHeadersEnd),
    blockingStylesheetsReadyMs: blockingStylesheets.length
      ? Math.max(...blockingStylesheets.map(({ networkEndTime }) => networkEndTime))
      : undefined,
    documentProtocol: document?.protocol,
    documentConnectionReused: document?.connectionReused,
    blockingStylesheets: blockingStylesheets.map(({ url, networkRequestTime, networkEndTime }) => ({
      url,
      startMs: networkRequestTime,
      endMs: networkEndTime,
    })),
  }
}

async function measurePair(target, run, device) {
  const { url, save, output, samples } = target
  const missing = (cache) =>
    cacheModes.includes(cache) &&
    !samples.some(
      (sample) => sample.device === device && sample.cache === cache && sample.run === run,
    )
  if (!cacheModes.some(missing)) return
  const browser = await launch({
    executablePath: process.env.CHROME_PATH ?? chromium.executablePath(),
    headless: true,
    pipe: true,
    defaultViewport: null,
    args: ["--disable-background-networking"],
  })
  try {
    const sequence = missing("warm") ? ["cold", "warm"] : ["cold"]
    for (const cache of sequence) {
      const page = await browser.newPage()
      const result = await bounded(
        lighthouse(
          url,
          {
            logLevel: "error",
            // A fresh browser profile supplies the cold cache. Preserve it for the warm navigation.
            disableStorageReset: true,
            onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
          },
          device === "desktop" ? desktopConfig : undefined,
          page,
        ),
        90000,
        `${device} ${cache} Lighthouse run`,
      )
      if (!result || result.lhr.runtimeError) {
        throw new Error(result?.lhr.runtimeError?.message ?? `Lighthouse did not run for ${url}`)
      }
      if (!missing(cache)) continue
      const { lhr, artifacts } = result
      const prefix = [device, cache, run].join("-")
      const network = lhr.audits["network-requests"]?.details?.items ?? []
      const reportedMetrics = lhr.audits.metrics?.details?.items?.[0]
      const networkBytes = (type) =>
        network.reduce(
          (sum, request) =>
            sum + (!type || request.resourceType === type ? (request.transferSize ?? 0) : 0),
          0,
        )
      const document = artifacts.DevtoolsLog.find(
        (entry) => entry.method === "Network.responseReceived" && entry.params.type === "Document",
      )?.params.response
      const sample = {
        device,
        cache,
        run,
        collectedAt: lhr.fetchTime,
        userAgent: lhr.environment?.hostUserAgent,
        benchmarkIndex: lhr.environment?.benchmarkIndex,
        status: document?.status,
        responseHeaders: document?.headers,
        score: lhr.categories.performance.score * 100,
        requests: network.length,
        transferBytes: networkBytes(),
        scriptTransferBytes: networkBytes("Script"),
        styleTransferBytes: networkBytes("Stylesheet"),
        fontTransferBytes: networkBytes("Font"),
        observedFcpMs: reportedMetrics?.observedFirstContentfulPaint,
        observedLcpMs: reportedMetrics?.observedLargestContentfulPaint,
        ...measureDelivery(lhr, network, document),
      }
      for (const [field, audit] of Object.entries(numericAudits)) {
        sample[field] = lhr.audits[audit]?.numericValue
      }
      await Promise.all([
        save(prefix + ".lhr.json", lhr),
        save(prefix + ".trace.json", artifacts.Trace),
        save(prefix + ".devtools.json", artifacts.DevtoolsLog),
      ])
      samples.push(sample)
      await summarize(target)
      console.log(
        `${output}: ${prefix} score=${sample.score} FCP=${Math.round(sample.fcpMs)}ms LCP=${Math.round(sample.lcpMs)}ms`,
      )
    }
  } finally {
    try {
      await bounded(browser.close(), 5000, "Chrome exit")
    } catch {
      browser.process()?.kill("SIGKILL")
    }
  }
}

async function runPair(target, run, device) {
  if (
    cacheModes.every((cache) =>
      target.samples.some(
        (sample) => sample.device === device && sample.cache === cache && sample.run === run,
      ),
    )
  )
    return
  const { localDirectory, localHtmlDigest, route, url, output, samples, failures } = target
  const payload = {
    target: { localDirectory, localHtmlDigest, route, url, output, samples, failures },
    run,
    device,
  }
  const child = spawn(
    process.execPath,
    [fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    {
      env: { ...process.env, [workerEnv]: JSON.stringify(payload) },
      stdio: ["ignore", "inherit", "pipe"],
    },
  )
  let stderr = ""
  child.stderr.on("data", (chunk) => {
    process.stderr.write(chunk)
    stderr = (stderr + chunk).slice(-4000)
  })
  const [code, signal] = await once(child, "close")
  try {
    const latest = JSON.parse(await readFile(join(output, "summary.json"), "utf8"))
    target.samples = latest.samples
  } catch (error) {
    if (error.code !== "ENOENT") throw error
  }
  if (code !== 0) throw new Error(`Lighthouse pair exited with ${signal ?? code}: ${stderr.trim()}`)
}

async function summarizePairs([baseline, candidate]) {
  const key = ({ device, cache, run }) => `${device}/${cache}/${run}`
  const before = new Map(baseline.samples.map((sample) => [key(sample), sample]))
  const results = []
  for (const device of devices) {
    for (const cache of cacheModes) {
      const pairs = candidate.samples
        .filter(
          (sample) => sample.device === device && sample.cache === cache && sample.run <= repeats,
        )
        .flatMap((sample) => (before.has(key(sample)) ? [[before.get(key(sample)), sample]] : []))
      const metrics = {}
      const fields = [
        ...Object.keys(numericAudits),
        ...deliveryMetrics,
        "observedFcpMs",
        "observedLcpMs",
        "score",
        "transferBytes",
        "scriptTransferBytes",
        "styleTransferBytes",
        "fontTransferBytes",
        "requests",
      ]
      for (const field of fields) {
        const values = pairs
          .map(([left, right]) => [left[field], right[field]])
          .filter((pair) => pair.every(Number.isFinite))
        if (!values.length) continue
        const deltas = values.map(([left, right]) => right - left)
        const ratios = values.flatMap(([left, right]) => (left > 0 ? [right / left] : []))
        metrics[field] = {
          baselineMedian: median(values.map(([left]) => left)),
          candidateMedian: median(values.map(([, right]) => right)),
          pairedMedianDelta: median(deltas),
          pairedDeltaRange: [Math.min(...deltas), Math.max(...deltas)],
          ...(ratios.length && { pairedMedianRatio: median(ratios) }),
        }
      }
      results.push({ device, cache, expectedPairs: repeats, measuredPairs: pairs.length, metrics })
    }
  }
  const summary = {
    route: baseline.route,
    baseline: baseline.localHtmlDigest,
    candidate: candidate.localHtmlDigest,
    results,
  }
  await writeFile(
    join(resolve(values.output), "paired.json"),
    JSON.stringify(summary, null, 2) + "\n",
  )
}

async function runMeasurements() {
  if (values["compare-directory"]) {
    await addTarget(resolve(values.output, "baseline"), values.directory)
    await addTarget(resolve(values.output, "candidate"), values["compare-directory"])
  } else await addTarget(resolve(values.output), values.directory)

  let failed = false
  for (let run = 1; !values["diagnostics-only"] && run <= repeats; run++) {
    const order = run % 2 ? targets : [...targets].reverse()
    for (const device of devices) {
      for (const target of order) {
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            await runPair(target, run, device)
            break
          } catch (error) {
            const failure = { run, device, attempt, message: error.message }
            target.failures.push(failure)
            await summarize(target)
            console.error(JSON.stringify({ url: target.url, ...failure }))
            if (attempt === 3) failed = true
          }
        }
      }
    }
  }
  if (targets.length === 2 && !values["diagnostics-only"]) await summarizePairs(targets)
  for (const target of targets) {
    for (const device of devices) {
      try {
        await captureDiagnostics(target, device)
      } catch (error) {
        failed = true
        target.failures.push({ device, phase: "diagnostics", message: error.message })
        await summarize(target)
        console.error(error)
      }
    }
  }
  if (failed) process.exitCode = 1
}

if (worker) {
  await measurePair(withWriter(worker.target), worker.run, worker.device)
} else {
  try {
    await runMeasurements()
  } finally {
    for (const { local } of targets) local?.server.close()
  }
}
