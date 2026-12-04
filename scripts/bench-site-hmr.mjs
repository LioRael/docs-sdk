import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { arch, cpus, platform, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { chromium } from "@playwright/test"

const checkouts = process.argv.slice(2).map((path) => resolve(path))
if (checkouts.length !== 2)
  throw new Error("Usage: node scripts/bench-site-hmr.mjs <built baseline> <built candidate>")

const repetitions = 7
const pageCount = 100
const route = "/guide/part-0/page-0/"
const scratch = await mkdtemp(join(tmpdir(), "docs-sdk-hmr-"))
const original =
  "# Guide\n\nA measured reading workload.\n\n## Install\n\n```ts\nconfigure({ enabled: true })\n```\n\nInitial file contents.\n"
const hosts = []
let browser

function summary(samples) {
  const sorted = [...samples].sort((left, right) => left - right)
  return {
    min: sorted[0],
    median: sorted[Math.floor(sorted.length / 2)],
    max: sorted.at(-1),
    samples,
  }
}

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

async function start(checkout, index) {
  const root = join(scratch, String(index))
  await fixture(root)
  const started = performance.now()
  const child = spawn(
    process.execPath,
    [join(checkout, "packages/cli/dist/cli.js"), "dev", "--root", root, "--port", "0"],
    { stdio: ["ignore", "ignore", "pipe"] },
  )
  const host = {
    checkout,
    child,
    exited: once(child, "close"),
    file: join(root, "content/pages/guide/part-0/page-0.md"),
    log: [],
    visible: [],
    build: [],
  }
  hosts.push(host)
  const lines = createInterface({ input: child.stderr })
  const origin = await new Promise((accept, reject) => {
    const timeout = setTimeout(() => reject(new Error(host.log.join("\n"))), 30_000)
    lines.on("line", (line) => {
      host.log.push(line)
      const url = /Serving .* at (http:\/\/[^ ]+)\. Watching/.exec(line)?.[1]
      if (url) {
        clearTimeout(timeout)
        accept(new URL(url).origin)
      }
    })
    child.once("exit", () => {
      clearTimeout(timeout)
      reject(new Error(host.log.join("\n")))
    })
  })
  host.readyMs = +(performance.now() - started).toFixed(2)
  host.context = await browser.newContext()
  host.page = await host.context.newPage()
  const connected = host.page.waitForResponse(
    (response) => response.url() === origin + "/__docs/events",
  )
  await host.page.goto(origin + route, { waitUntil: "load" })
  await connected
  await host.page.getByText("Initial file contents.").waitFor()
}

async function edit(host, marker) {
  await host.page.evaluate(() => {
    window.docsBenchmarkSentinel = true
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
  assert.equal(await host.page.evaluate(() => window.docsBenchmarkSentinel), true)
  const receipt = host.log
    .slice(before)
    .find((line) => line.startsWith(`Built ${pageCount} pages in `))
  const build = Number(/in (\d+) ms/.exec(receipt ?? "")?.[1])
  assert.ok(Number.isFinite(build), host.log.join("\n"))
  return { visible, build }
}

try {
  browser = await chromium.launch()
  for (const [index, checkout] of checkouts.entries()) await start(checkout, index)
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
          saveToTextMs: summary(visible),
          serverBuildMs: summary(build),
        })),
      },
      null,
      2,
    ),
  )
} finally {
  for (const host of hosts) {
    await host.context?.close()
    host.child.kill("SIGTERM")
    await host.exited
  }
  await browser?.close()
  await rm(scratch, { recursive: true, force: true })
}
