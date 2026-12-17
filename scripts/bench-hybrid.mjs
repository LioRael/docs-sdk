// Run from a built checkout: node scripts/bench-hybrid.mjs 30
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile, appendFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { gzipSync } from "node:zlib"

import { serve } from "./bench-static-server.mjs"

const size = Number(process.argv[2] ?? 30)
if (!Number.isSafeInteger(size) || size < 1) throw new Error("Supply a positive page count.")
const baselineArg = process.argv.indexOf("--baseline")
const checkout = baselineArg === -1 ? "." : process.argv[baselineArg + 1]
if (!checkout) throw new Error("Supply a built checkout after --baseline.")
const cli = resolve(checkout, "packages/cli/dist/cli.js")
const scratch = resolve(checkout, ".docs-sdk")
await mkdir(scratch, { recursive: true })
const root = await mkdtemp(join(scratch, "hybrid-bench-"))
const results = []
const browser = process.argv.includes("--browser")
  ? await (await import("@playwright/test")).chromium.launch()
  : undefined

async function measureReader(output, interactive) {
  const { origin, server } = await serve(output)
  const url = origin + "/guide/page-0/"
  const plain = await browser.newContext({ javaScriptEnabled: false })
  const context = await browser.newContext()
  try {
    const staticPage = await plain.newPage()
    await staticPage.goto(url)
    const noJsHeadings = await staticPage.locator("main h2").count()
    const noJsFallback =
      !interactive || (await staticPage.getByText("Counter preview", { exact: true }).count()) === 1
    if (noJsHeadings < 10 || !noJsFallback) throw new Error("Static reading failed.")
    const page = await context.newPage()
    const session = await context.newCDPSession(page)
    await page.goto(url)
    await page.waitForFunction(
      () => performance.getEntriesByName("first-contentful-paint").length > 0,
    )
    const fcpMs = await page.evaluate(() =>
      Math.round(performance.getEntriesByName("first-contentful-paint")[0].startTime),
    )
    async function ready() {
      if (interactive) {
        const wrapper = page.locator("[data-docs-island]")
        await wrapper.scrollIntoViewIfNeeded()
        await wrapper.locator("button").waitFor()
      }
    }
    async function memory() {
      await session.send("HeapProfiler.collectGarbage")
      const { usedSize } = await session.send("Runtime.getHeapUsage")
      const { nodes, jsEventListeners } = await session.send("Memory.getDOMCounters")
      return { heapBytes: usedSize, nodes, jsEventListeners }
    }
    await ready()
    const before = await memory()
    const transitions = size > 1 ? 8 : 0
    for (let i = 0; i < transitions; i++) {
      const next = "/guide/page-" + ((i + 1) % 2) + "/"
      await page
        .locator('a[href="' + next + '"]')
        .first()
        .evaluate((link) => /** @type {HTMLElement} */ (link).click())
      await page.waitForURL(origin + next)
      await page.waitForFunction(
        (title) => document.querySelector("h1")?.textContent.trim() === title,
        "Guide " + ((i + 1) % 2),
      )
      await ready()
    }
    const after = await memory()
    const lifecycle = await page.evaluate(() => ({
      mounts: /** @type {Window & { benchMounts?: number }} */ (window).benchMounts ?? 0,
      disposals: /** @type {Window & { benchDisposals?: number }} */ (window).benchDisposals ?? 0,
    }))
    if (
      interactive &&
      (lifecycle.mounts !== transitions + 1 || lifecycle.disposals !== transitions)
    )
      throw new Error("Unexpected island lifecycle: " + JSON.stringify(lifecycle))
    return { fcpMs, noJsHeadings, noJsFallback, transitions, before, after, ...lifecycle }
  } finally {
    await context.close()
    await plain.close()
    server.close()
  }
}
try {
  for (const mode of baselineArg === -1 ? ["static", "partial", "full", "island"] : ["static"]) {
    const project = join(root, mode)
    const pages = join(project, "content/pages/guide")
    const site = join(project, "site")
    await mkdir(pages, { recursive: true })
    await mkdir(site)
    await writeFile(join(project, "package.json"), '{"private":true,"type":"module"}')
    const interactive = mode === "island"
    await writeFile(
      join(project, "docs.config.ts"),
      'import {defineConfig} from "@docs-sdk-dev/site/config";export default defineConfig(' +
        (interactive
          ? '{ components: [{name:"Counter", markdown:()=>"Counter preview",web:"site/counter.tsx"}] }'
          : "{}") +
        ")",
    )
    if (interactive)
      await writeFile(
        join(site, "counter.tsx"),
        'import {createSignal,onCleanup} from "solid-js";export default function Counter(){window.benchMounts=(window.benchMounts??0)+1;onCleanup(()=>{window.benchDisposals=(window.benchDisposals??0)+1});const [n,set]=createSignal(0);return <button onClick={()=>set(n()+1)}>{n()}</button>}',
      )
    if (mode !== "static")
      await writeFile(
        join(site, "theme.tsx"),
        'import {defineTheme} from "@docs-sdk-dev/solid/theme";export default defineTheme({renderers:{' +
          (mode === "full"
            ? "paragraph:p=>p.renderDefault(),link:p=>p.renderDefault(),strong:p=>p.renderDefault(),codeBlock:p=>p.renderDefault(),"
            : "") +
          'heading:p=><h2 id={p.node.anchor} data-bench-heading="">{p.children}</h2>}})',
      )
    const ext = interactive ? ".mdx" : ".md"
    function pageText(i) {
      return (
        "# Guide " +
        i +
        "\n\n" +
        Array.from(
          { length: 10 },
          (_, j) =>
            "## Topic " +
            j +
            "\n\nRead **the example** at [its anchor](#topic-" +
            j +
            ").\n\n```sh\nbun run example\n```\n",
        ).join("\n") +
        (interactive ? "\n<Counter />\n" : "")
      )
    }
    for (let i = 0; i < size; i++) await writeFile(join(pages, "page-" + i + ext), pageText(i))
    function build() {
      const start = performance.now()
      execFileSync(process.execPath, [cli, "build", "--root", project], {
        env: { ...process.env, DOCS_SDK_PROJECTION_CACHE: "on" },
        stdio: ["ignore", "pipe", "inherit"],
      })
      return Math.round(performance.now() - start)
    }
    const coldMs = build(),
      warmMs = build()
    await appendFile(join(pages, "page-0" + ext), "\nOne edit.\n")
    const editMs = build()
    const output = join(project, "dist/site")
    const html = await readFile(join(output, "guide/page-0/index.html"))
    const entry = html.toString().match(/<script[^>]+data-docs-client[^>]+src="([^"]+)"/)?.[1]
    if (!entry) throw new Error("Missing client entry.")
    const assets = await readdir(join(output, "assets"), { recursive: true })
    let jsGzipBytes = 0
    for (const asset of assets.filter((name) => name.endsWith(".js")))
      jsGzipBytes += gzipSync(await readFile(join(output, "assets", asset))).byteLength
    results.push({
      mode,
      pages: size,
      coldMs,
      warmMs,
      editMs,
      ...(browser && { reader: await measureReader(output, interactive) }),
      sampleHtmlBytes: html.length,
      entryGzipBytes: gzipSync(await readFile(join(output, entry))).length,
      jsGzipBytes,
    })
  }
  console.log(JSON.stringify(results, null, 2))
} finally {
  await browser?.close()
  await rm(root, { recursive: true, force: true })
}
