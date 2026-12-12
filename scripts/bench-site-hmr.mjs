import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { arch, cpus, platform, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { chromium } from "@playwright/test"
import { summarize } from "./bench-samples.mjs"

const checkouts = process.argv.slice(2).map((path) => resolve(path))
if (checkouts.length !== 2)
  throw new Error("Usage: node scripts/bench-site-hmr.mjs <built baseline> <built candidate>")

const repetitions = 7
const pageCount = 100
const route = "/guide/part-0/page-0/"
const scratch = await mkdtemp(join(tmpdir(), "docs-sdk-hmr-"))
const original =
  "# Guide\n\nA measured reading workload.\n\n## Install\n\n```ts\nconfigure({ enabled: true })\n```\n\nInitial file contents.\n"
/** @type {Array<() => Promise<void>>} */
const stopHosts = []
/** @type {import("@playwright/test").Browser | undefined} */
let browser

/** @param {string} root */
async function fixture(root) {
  for (let part = 0; part < 5; part++) {
    const folder = join(root, "content/pages/guide", "part-" + part)
    await mkdir(folder, { recursive: true })
    await Promise.all(
      Array.from({ length: pageCount / 5 }, (_, page) =>
        writeFile(join(folder, "page-" + page + ".md"), original),
      ),
    )
  }
  await writeFile(
    join(root, "docs.config.ts"),
    'export default { site: { title: "Measured Docs", navigation: { sidebar: "window" } } }\n',
  )
}

/**
 * @param {import("@playwright/test").Browser} browser
 * @param {string} checkout
 * @param {number} index
 */
async function start(browser, checkout, index) {
  const root = join(scratch, String(index))
  await fixture(root)
  const started = performance.now()
  const child = spawn(
    process.execPath,
    [join(checkout, "packages/cli/dist/cli.js"), "dev", "--root", root, "--port", "0"],
    { stdio: ["ignore", "ignore", "pipe"] },
  )
  const exited = once(child, "close")
  stopHosts.push(async () => {
    child.kill("SIGTERM")
    await exited
  })
  /** @type {string[]} */
  const log = []
  const lines = createInterface({ input: child.stderr })
  /** @type {string} */
  const origin = await new Promise((accept, reject) => {
    const timeout = setTimeout(() => reject(new Error(log.join("\n"))), 30_000)
    lines.on("line", (line) => {
      log.push(line)
      const url = /Serving .* at (http:\/\/[^ ]+)\. Watching/.exec(line)?.[1]
      if (url) {
        clearTimeout(timeout)
        accept(new URL(url).origin)
      }
    })
    child.once("exit", () => {
      clearTimeout(timeout)
      reject(new Error(log.join("\n")))
    })
  })
  const readyMs = +(performance.now() - started).toFixed(2)
  const context = await browser.newContext()
  const page = await context.newPage()
  const connected = page.waitForResponse((response) => response.url() === origin + "/__docs/events")
  await page.goto(origin + route, { waitUntil: "load" })
  await connected
  await page.getByText("Initial file contents.").waitFor()
  /** @type {number[]} */
  const visible = []
  /** @type {number[]} */
  const build = []
  return {
    checkout,
    page,
    log,
    readyMs,
    visible,
    build,
    file: join(root, "content/pages/guide/part-0/page-0.md"),
  }
}

/**
 * @param {Awaited<ReturnType<typeof start>>} host
 * @param {string} marker
 */
async function edit(host, marker) {
  await host.page.evaluate(() => {
    Object.assign(window, { docsBenchmarkSentinel: true })
  })
  const before = host.log.length
  const started = performance.now()
  await writeFile(host.file, original.replace("Initial file contents.", marker))
  await host.page.waitForFunction(
    (text) => document.querySelector("main")?.textContent?.includes(text),
    marker,
    { polling: "raf" },
  )
  const visible = +(performance.now() - started).toFixed(2)
  assert.equal(
    await host.page.evaluate(
      () => "docsBenchmarkSentinel" in window && window.docsBenchmarkSentinel === true,
    ),
    true,
  )
  const receipt = host.log
    .slice(before)
    .find((line) => line.startsWith(`Built ${pageCount} pages in `))
  const build = Number(/in (\d+) ms/.exec(receipt ?? "")?.[1])
  assert.ok(Number.isFinite(build), host.log.join("\n"))
  return { visible, build }
}

try {
  browser = await chromium.launch()
  const hosts = []
  for (const [index, checkout] of checkouts.entries())
    hosts.push(await start(browser, checkout, index))
  // Warm each host once, then alternate order. Every edit produces a fresh revision in each fixture.
  for (let round = 0; round <= repetitions; round++) {
    for (const index of round % 2 ? [1, 0] : [0, 1]) {
      const host = hosts[index]
      const { visible, build } = await edit(host, `Published HMR marker ${round}.`)
      if (round) {
        host.visible.push(visible)
        host.build.push(build)
      }
    }
  }
  console.log(
    JSON.stringify(
      {
        node: process.version,
        chromium: browser.version(),
        platform: platform(),
        architecture: arch(),
        processor: cpus()[0]?.model,
        pages: pageCount,
        repetitions,
        results: hosts.map(({ checkout, readyMs, visible, build }) => ({
          checkout,
          readyMs,
          saveToTextMs: summarize(visible),
          serverBuildMs: summarize(build),
        })),
      },
      null,
      2,
    ),
  )
} finally {
  try {
    await browser?.close()
  } finally {
    await Promise.all(stopHosts.map((stop) => stop()))
    await rm(scratch, { recursive: true, force: true })
  }
}
