import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { performance } from "node:perf_hooks"
import { gzipSync } from "node:zlib"
import assert from "node:assert/strict"
import { chromium, type Response } from "@playwright/test"
import { serveDev } from "../packages/cli/src/dev.ts"

const repeats = Number(process.argv[2] ?? 3)
if (!Number.isSafeInteger(repeats) || repeats < 1)
  throw new Error("Expected a positive repeat count")
const frameworks = ["solid", "react", "vue", "svelte"]
await mkdir(".docs-sdk", { recursive: true })
const directory = await mkdtemp(resolve(".docs-sdk/context-network-"))
const browser = await chromium.launch()
let server: Awaited<ReturnType<typeof serveDev>> | undefined
let plain: Awaited<ReturnType<typeof serveDev>> | undefined
const plainRoot = await mkdtemp(resolve(".docs-sdk/plain-network-"))
try {
  await cp("tests/fixtures/registered-examples", directory, { recursive: true })
  const start = performance.now()
  server = await serveDev(directory, { port: 0, log() {} })
  const build = Math.round(performance.now() - start)
  await mkdir(resolve(plainRoot, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(plainRoot, "content/pages/guide/plain.md"),
    "# Plain guide\n\nPlain Markdown with no registered examples or context.",
  )
  plain = await serveDev(plainRoot, { port: 0, log() {} })
  const rows = []
  for (const framework of ["plain", "no-js", ...frameworks, "unavailable"]) {
    const samples = []
    for (let repeat = 0; repeat < repeats; repeat++) {
      const context = await browser.newContext({ javaScriptEnabled: framework !== "no-js" })
      try {
        const page = await context.newPage()
        const scripts: Response[] = []
        page.on("response", (r) => {
          if (r.request().resourceType() === "script") scripts.push(r)
        })
        const path =
          framework === "plain"
            ? "/guide/plain/"
            : framework === "unavailable"
              ? "/guide/sparse/?ctx.framework=vue"
              : "/guide/variants/?ctx.framework=" + (framework === "no-js" ? "react" : framework)
        const start = performance.now()
        const doc = await page.goto(
          new URL(path, framework === "plain" ? plain.url : server.url).href,
        )
        if (framework === "plain")
          await page.getByRole("heading", { name: "Plain guide" }).waitFor()
        else if (framework === "no-js")
          await page.getByText("Portable variant for react.", { exact: true }).waitFor()
        else if (framework === "unavailable")
          await page.getByText("Example unavailable for this context.").waitFor()
        else {
          if (framework === "solid")
            await page.getByRole("button", { name: "Run counter/basic example" }).click()
          await page.getByRole("button", { name: framework + " 0", exact: true }).waitFor()
        }
        const ready = Math.round(performance.now() - start)
        await page.waitForLoadState("networkidle")
        const chunks = await Promise.all(
          scripts.map(async (response) => {
            const bytes = await response.body()
            return {
              path: new URL(response.url()).pathname,
              bytes: bytes.length,
              gzip: gzipSync(bytes, { level: 9 }).length,
              frameworks: frameworks.filter((name) => bytes.includes("disposed-" + name)),
            }
          }),
        )
        const selected = [...new Set(chunks.flatMap((chunk) => chunk.frameworks))].sort()
        assert.deepEqual(selected, frameworks.includes(framework) ? [framework] : [])
        const runtimes = chunks.filter((c) => c.path.includes("-islands-"))
        for (const runtime of runtimes)
          assert.ok(
            runtime.path.includes("-" + framework + "-islands-"),
            "Unexpected runtime " + runtime.path,
          )
        samples.push({
          readyMs: ready,
          documentBytes: (await doc!.body()).length,
          scriptRequests: chunks.length,
          scriptBytes: chunks.reduce((n, c) => n + c.bytes, 0),
          scriptGzipBytes: chunks.reduce((n, c) => n + c.gzip, 0),
          selectedExampleBytes: chunks
            .filter((c) => c.frameworks.includes(framework))
            .reduce((n, c) => n + c.bytes, 0),
          unselectedExampleBytes: chunks
            .filter((c) => c.frameworks.some((name) => name !== framework))
            .reduce((n, c) => n + c.bytes, 0),
          runtimeChunks: runtimes.map((c) => ({ path: c.path, bytes: c.bytes })),
        })
      } finally {
        await context.close()
      }
    }
    const ordered = samples.sort((a, b) => a.readyMs - b.readyMs)
    rows.push({ framework, ...ordered[Math.floor(ordered.length / 2)] })
  }
  console.log(
    JSON.stringify({ repeats, chromium: browser.version(), buildMs: build, rows }, null, 2),
  )
} finally {
  await browser.close()
  await server?.close()
  await plain?.close()
  await rm(directory, { recursive: true, force: true })
  await rm(plainRoot, { recursive: true, force: true })
}
