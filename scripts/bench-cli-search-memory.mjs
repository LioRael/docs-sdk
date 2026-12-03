import assert from "node:assert/strict"
import { spawn, execFileSync } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve, join } from "node:path"
import { createInterface } from "node:readline"
import { chromium } from "@playwright/test"
import { serve } from "./bench-static-server.mjs"

const cli = resolve("packages/cli/dist/cli.js")
const staticServer = await serve(resolve("apps/playground/dist/site"))
const rounds = []
await mkdir(".docs-sdk", { recursive: true })
try {
  for (let round = 1; round <= 3; round++) {
    const project = await mkdtemp(resolve(".docs-sdk/cli-start-"))
    let helpMs, devMs
    try {
      await mkdir(join(project, "content/pages/guide"), { recursive: true })
      await writeFile(join(project, "content/pages/guide/start.md"), "# Startup sample\n")
      const helpStart = performance.now()
      assert.match(
        execFileSync(process.execPath, [cli, "--help"], { cwd: project, encoding: "utf8" }),
        /Usage: docs <command>/,
      )
      helpMs = Math.round(performance.now() - helpStart)
      const devStart = performance.now()
      const dev = spawn(process.execPath, [cli, "dev", "--port", "0"], {
        cwd: project,
        stdio: ["ignore", "pipe", "pipe"],
      })
      const closed = once(dev, "close")
      const timeout = setTimeout(() => dev.kill("SIGTERM"), 60_000)
      const lines = createInterface({ input: dev.stderr })
      try {
        for await (const line of lines) {
          const address = /Serving .* at (http:\/\/[^ ]+\/)\. Watching/.exec(line)?.[1]
          if (!address) continue
          const response = await fetch(new URL("guide/start/", address), {
            signal: AbortSignal.timeout(5000),
          })
          assert.equal(response.status, 200)
          assert.match(await response.text(), /Startup sample/)
          devMs = Math.round(performance.now() - devStart)
          break
        }
        assert.ok(devMs, "Dev did not serve the fixture")
      } finally {
        clearTimeout(timeout)
        dev.kill("SIGTERM")
        await closed
      }
    } finally {
      await rm(project, { recursive: true, force: true })
    }
    const browser = await chromium.launch()
    try {
      const page = await browser.newPage()
      const cdp = await page.context().newCDPSession(page)
      await page.goto(staticServer.origin + "/guide/getting-started/", { waitUntil: "networkidle" })
      async function heap() {
        await cdp.send("HeapProfiler.collectGarbage")
        return (await cdp.send("Runtime.getHeapUsage")).usedSize
      }
      const beforeHeapBytes = await heap()
      await page.keyboard.press("ControlOrMeta+k")
      await page.keyboard.type("filter components by framework", { delay: 4 })
      const first = page.getByRole("option").first()
      await first.waitFor()
      const firstResult = await first.innerText()
      assert.match(firstResult, /List components/)
      const afterHeapBytes = await heap()
      rounds.push({
        round,
        helpMs,
        devMs,
        beforeHeapBytes,
        afterHeapBytes,
        deltaBytes: afterHeapBytes - beforeHeapBytes,
        firstResult,
        browser: browser.version(),
      })
    } finally {
      await browser.close()
    }
  }
  console.log(
    JSON.stringify(
      { node: process.version, platform: process.platform, arch: process.arch, rounds },
      null,
      2,
    ),
  )
} finally {
  await new Promise((done) => staticServer.server.close(done))
}
