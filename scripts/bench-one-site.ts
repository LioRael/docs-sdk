import { installPacked, packedRelease } from "./packed-install.js"
import { execFileSync, spawn, type ChildProcess } from "node:child_process"
import { cpus, totalmem, tmpdir } from "node:os"
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { gzipSync } from "node:zlib"
import { createProject } from "create-docs-sdk"
import { chromium, type Browser } from "@playwright/test"

// Compare the default Solid Site with the One host on identical generated content.
// Usage: node --import tsx scripts/bench-one-site.ts [page-count...]
const counts = process.argv.slice(2).map(Number)
if (!counts.length) counts.push(100, 1000, 10000)
const repeats = Number(process.env.DOCS_BENCH_REPEATS ?? 3)
const workspace = process.cwd()
const cli = join(workspace, "packages/cli/dist/cli.js")
const scratch = await mkdtemp(join(tmpdir(), "docs-one-bench-"))
const solid = join(scratch, "solid")
const one = join(scratch, "one")
const routes = '{ docs: "lib/docs.ts", page: "lib/docs-page.tsx", home: ["guide", "introduction"] }'
let port = 5100

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!
const report = (entry: Record<string, unknown>) => console.log(JSON.stringify(entry))
function time(command: string, args: string[], cwd: string, env: Record<string, string> = {}) {
  const start = performance.now()
  const stdout = execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1 << 28,
  })
  return { ms: Math.round(performance.now() - start), stdout }
}

const page = (i: number) =>
  `# Guide ${i}\n\nInstall and configure feature ${i}.\n\n## Install\n\n\`\`\`ts\nconfigure(${i})\n\`\`\`\n\n## Options\n\nThe options of feature ${i} follow the defaults.\n`
const capability = `---
dimensionDefinitions:
  inputMethod:
    kind: preference
    values: [first, second]
    default: first
---

# Capability

<Tabs context="inputMethod">
<Tab title="First" value="first">First panel.</Tab>
<Tab title="Second" value="second">Second panel.</Tab>
</Tabs>
`

async function writeContent(root: string, pages: number) {
  const content = join(root, "content")
  await rm(content, { recursive: true, force: true })
  await mkdir(join(content, "guide"), { recursive: true })
  await writeFile(join(content, "guide/introduction.md"), "# Introduction\n\nStart here.\n")
  await writeFile(join(content, "guide/capability.mdx"), capability)
  for (let i = 0; i < pages; i++) {
    const group = join(content, "guide/part-" + Math.floor(i / 100))
    if (i % 100 === 0) await mkdir(group, { recursive: true })
    await writeFile(join(group, "page-" + i + ".md"), page(i))
  }
  await writeFile(
    join(root, "docs.config.ts"),
    'export default { site: { navigation: { sidebar: "window" } } }\n',
  )
}

async function clean(root: string) {
  for (const path of [".docs-sdk", "dist"])
    await rm(join(root, path), { recursive: true, force: true })
}

function start(command: string, args: string[], cwd: string, env: Record<string, string> = {}) {
  return spawn(command, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "ignore", "ignore"],
    detached: true,
  })
}
function stop(server: ChildProcess) {
  try {
    process.kill(-server.pid!, "SIGTERM")
  } catch {}
}
async function ready(origin: string, path: string, limit = 180_000) {
  const begin = performance.now()
  while (performance.now() - begin < limit) {
    const status = await fetch(origin + path).then(
      (response) => response.status,
      () => 0,
    )
    if (status === 200) return Math.round(performance.now() - begin)
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error("Timed out waiting for " + origin + path)
}
/** The resident memory of a process tree, in MiB. */
function rss(pid: number) {
  const table = execFileSync("ps", ["-axo", "pid=,ppid=,rss="], { encoding: "utf8" })
  const rows = table
    .trim()
    .split("\n")
    .map((line) => line.trim().split(/\s+/).map(Number) as [number, number, number])
  const tree = new Set([pid])
  for (let changed = true; changed;) {
    changed = false
    for (const [child, parent] of rows)
      if (tree.has(parent) && !tree.has(child)) {
        tree.add(child)
        changed = true
      }
  }
  return Math.round(rows.reduce((sum, [p, , kb]) => sum + (tree.has(p) ? kb : 0), 0) / 1024)
}

async function throughput(origin: string, pages: number, seconds = 10, concurrency = 16) {
  const end = performance.now() + seconds * 1000
  let ok = 0
  let failed = 0
  const latencies: number[] = []
  await Promise.all(
    Array.from({ length: concurrency }, async (_, worker) => {
      for (let n = worker; performance.now() < end; n += concurrency) {
        const i = (n * 7919) % pages
        const begin = performance.now()
        const response = await fetch(`${origin}/guide/part-${Math.floor(i / 100)}/page-${i}/`)
        await response.arrayBuffer()
        latencies.push(performance.now() - begin)
        if (response.status === 200) ok++
        else failed++
      }
    }),
  )
  latencies.sort((a, b) => a - b)
  return {
    rps: Math.round(ok / seconds),
    failed,
    p50: Math.round(latencies[Math.floor(latencies.length / 2)]!),
    p95: Math.round(latencies[Math.floor(latencies.length * 0.95)]!),
  }
}

/** Initial JavaScript, LCP, time until a bound tab responds, tab switch and soft navigation. */
async function browserMetrics(browser: Browser, origin: string) {
  const samples: Record<string, number>[] = []
  for (let run = 0; run < repeats; run++) {
    const context = await browser.newContext()
    const tab = await context.newPage()
    const scripts: Promise<Buffer>[] = []
    tab.on("response", (response) => {
      if (response.request().resourceType() === "script")
        scripts.push(response.body().catch(() => Buffer.alloc(0)))
    })
    await tab.goto(origin + "/guide/capability/", { waitUntil: "load" })
    // Interactive: the first time a click on a bound tab is handled.
    const second = tab.getByRole("tab", { name: "Second", exact: true })
    const interactive = await tab.evaluate(async () => {
      for (;;) {
        const control = [...document.querySelectorAll('[role="tab"]')].find(
          (item) => item.textContent?.trim() === "Second",
        ) as HTMLElement | undefined
        control?.click()
        if (control?.getAttribute("aria-selected") === "true") return performance.now()
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
    })
    const lcp = await tab.evaluate(
      () =>
        new Promise<number>((resolve) => {
          new PerformanceObserver((list) => {
            const entries = list.getEntries()
            resolve(entries.at(-1)!.startTime)
          }).observe({ type: "largest-contentful-paint", buffered: true })
          setTimeout(() => resolve(-1), 2000)
        }),
    )
    await tab.waitForLoadState("networkidle")
    const bodies = await Promise.all(scripts)
    // A dimension switch after hydration.
    const first = tab.getByRole("tab", { name: "First", exact: true })
    const switchStart = Date.now()
    await first.click()
    await tab.waitForFunction(() =>
      [...document.querySelectorAll('[role="tab"]')].some(
        (item) =>
          item.textContent?.trim() === "First" && item.getAttribute("aria-selected") === "true",
      ),
    )
    const dimensionSwitch = Date.now() - switchStart
    void second
    // Soft navigation through the sidebar.
    await tab.evaluate(() => Reflect.set(window, "__bench", 1))
    const link = tab.locator('a[href$="/guide/introduction/"]:visible').first()
    const navStart = Date.now()
    await link.click()
    await tab.waitForFunction(() => document.querySelector("h1")?.textContent === "Introduction")
    const navigation = Date.now() - navStart
    const soft = await tab.evaluate(() => Reflect.get(window, "__bench") === 1)
    samples.push({
      scriptRaw: bodies.reduce((sum, body) => sum + body.length, 0),
      scriptGzip: bodies.reduce((sum, body) => sum + gzipSync(body).length, 0),
      scripts: bodies.length,
      lcp: Math.round(lcp),
      interactive: Math.round(interactive),
      dimensionSwitch,
      navigation,
      softNavigation: soft ? 1 : 0,
    })
    await context.close()
  }
  return Object.fromEntries(
    Object.keys(samples[0]!).map((key) => [key, median(samples.map((sample) => sample[key]!))]),
  )
}

async function hmr(browser: Browser, origin: string, root: string) {
  const file = join(root, "content/guide/part-0/page-1.md")
  const tab = await browser.newPage()
  await tab.goto(origin + "/guide/part-0/page-1/", { waitUntil: "load", timeout: 300_000 })
  await tab.waitForTimeout(1500)
  await tab.evaluate(() => Reflect.set(window, "__hmr", 1))
  const times: number[] = []
  for (let run = 0; run < repeats; run++) {
    const title = `Edited ${run} ${Date.now()}`
    const begin = Date.now()
    await writeFile(file, page(1).replace("# Guide 1", "# " + title))
    // A host may patch the page or reload it, so poll across navigations.
    for (const limit = Date.now() + 300_000; ;) {
      const heading = await tab
        .evaluate(() => document.querySelector("h1")?.textContent)
        .catch(() => undefined)
      if (heading === title) break
      if (Date.now() > limit) throw new Error("No update for " + title)
      await new Promise((resolve) => setTimeout(resolve, 20))
    }
    times.push(Date.now() - begin)
    await tab.waitForTimeout(500)
  }
  // A full reload drops the marker.
  const kept = await tab.evaluate(() => Reflect.get(window, "__hmr") === 1)
  await tab.close()
  return { ms: median(times), samples: times, inPlace: kept }
}

try {
  const environment = {
    platform: process.platform,
    arch: process.arch,
    cpu: cpus()[0]?.model,
    cores: cpus().length,
    memoryGiB: Math.round(totalmem() / 2 ** 30),
    node: process.version,
    one: execFileSync("one", ["--version"], { encoding: "utf8" }).trim(),
    repeats,
  }
  report({ environment })

  const packed = packedRelease(scratch)
  const archives = new Map(packed.map(({ name, file }) => [name, file]))
  const tarball = (name: string) =>
    packed.find((record) => record.name === name || record.name === "@docs-sdk-dev/" + name)!.file
  await createProject(one, { framework: "one" })
  installPacked(
    one,
    archives,
    ["cli", "core", "reader", "web", "node", "react", "one", "create-docs-sdk"].map(tarball),
  )
  await mkdir(solid)
  const browser = await chromium.launch()

  for (const pages of counts) {
    const oneSsg = pages <= Number(process.env.DOCS_BENCH_ONE_SSG_MAX ?? 1000)
    await writeContent(solid, pages)
    await writeContent(one, pages)

    // Build: the Solid Site reports shared compile and Site publish phases. One compiles the same publication, then
    // runs its own bundler and static renderer.
    for (const phase of ["cold", "warm", "warm"]) {
      if (phase === "cold") await Promise.all([clean(solid), clean(one)])
      const site = time(process.execPath, [cli, "build", "--profile", "--root", solid], workspace)
      const { phasesMs } = JSON.parse(site.stdout) as { phasesMs: Record<string, number> }
      const shared = Math.round(
        phasesMs.capture! + phasesMs.openCaches! + phasesMs.loadProject! + phasesMs.compile!,
      )
      report({
        host: "solid",
        pages,
        phase,
        buildMs: site.ms,
        sharedMs: shared,
        hostMs: Math.round(phasesMs.publish!),
      })
      const publication = time(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `import { buildPublication } from "@docs-sdk-dev/one/build"; await buildPublication(process.cwd(), undefined, { routes: ${routes} })`,
        ],
        one,
      )
      // One serializes each page's navigation into its static HTML, so a full SSG build grows with the page count
      // squared. Above DOCS_BENCH_ONE_SSG_MAX pages only the shared publication is timed.
      const bundle = oneSsg ? time("one", ["build"], one) : undefined
      report({
        host: "one",
        pages,
        phase,
        ...(bundle
          ? { buildMs: publication.ms + bundle.ms, hostMs: bundle.ms }
          : { hostMs: "not measured: SSG over DOCS_BENCH_ONE_SSG_MAX" }),
        sharedMs: publication.ms,
      })
    }

    // Static delivery and browser metrics. The Solid Site is a static directory; One serves its SSG output.
    const { serve } = (await import("./bench-static-server.mjs")) as {
      serve(directory: string): Promise<{ origin: string; server: import("node:http").Server }>
    }
    const site = await serve(join(solid, "dist/site"))
    report({
      host: "solid",
      pages,
      mode: "static",
      ...(await browserMetrics(browser, site.origin)),
    })
    site.server.close()
    if (oneSsg) {
      const onePort = port++
      const oneStatic = start("one", ["serve"], one, { PORT: String(onePort), HOST: "127.0.0.1" })
      const oneOrigin = `http://127.0.0.1:${onePort}`
      const oneColdStart = await ready(oneOrigin, "/guide/introduction/")
      report({
        host: "one",
        pages,
        mode: "ssg",
        serverStartMs: oneColdStart,
        ...(await browserMetrics(browser, oneOrigin)),
      })
      stop(oneStatic)
    }

    // Request-time rendering: Solid builds its SSR server, One renames the catch-all route to +ssr.
    await Promise.all([clean(solid), clean(one)])
    const solidSsr = time(process.execPath, [cli, "build", "--ssr", "--root", solid], workspace)
    const catchAll = join(one, "routes/[...slug]+ssg.tsx")
    const ssrRoute = join(one, "routes/[...slug]+ssr.tsx")
    await rename(catchAll, ssrRoute)
    const oneSsrPublication = time(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `import { buildPublication } from "@docs-sdk-dev/one/build"; await buildPublication(process.cwd(), undefined, { routes: { ...${routes}, mode: "ssr" } })`,
      ],
      one,
    )
    const oneSsrBundle = time("one", ["build"], one)
    for (const [host, command, args, cwd, build] of [
      [
        "solid",
        process.execPath,
        [cli, "start", "--root", solid, "--host", "127.0.0.1", "--port"],
        workspace,
        solidSsr.ms,
      ],
      ["one", "one", ["serve"], one, oneSsrPublication.ms + oneSsrBundle.ms],
    ] as const) {
      const serverPort = port++
      const server =
        host === "solid"
          ? start(command, [...args, String(serverPort)], cwd)
          : start(command, [...args], cwd, { PORT: String(serverPort), HOST: "127.0.0.1" })
      const origin = `http://127.0.0.1:${serverPort}`
      const serverStartMs = await ready(origin, "/guide/part-0/page-1/")
      const idle = rss(server.pid!)
      const htmlBytes = (await (await fetch(`${origin}/guide/part-0/page-1/`)).arrayBuffer())
        .byteLength
      await throughput(origin, pages, 2)
      const load = await throughput(origin, pages)
      report({
        host,
        pages,
        mode: "ssr",
        buildMs: build,
        serverStartMs,
        htmlBytes,
        idleRssMiB: idle,
        loadedRssMiB: rss(server.pid!),
        ...load,
      })
      stop(server)
    }
    await rename(ssrRoute, catchAll)

    // Development: time from a saved Markdown edit to the updated heading in an open page.
    if (pages <= 1000 || process.env.DOCS_BENCH_DEV_ALL === "1") {
      await Promise.all([clean(solid), clean(one)])
      const solidPort = port++
      const solidDev = start(
        process.execPath,
        [cli, "dev", "--root", solid, "--port", String(solidPort)],
        workspace,
      )
      // The Site dev server listens on localhost.
      const solidOrigin = `http://localhost:${solidPort}`
      const solidStart = await ready(solidOrigin, "/guide/part-0/page-1/", 600_000)
      report({
        host: "solid",
        pages,
        mode: "dev",
        devStartMs: solidStart,
        hmr: await hmr(browser, solidOrigin, solid),
        rssMiB: rss(solidDev.pid!),
      })
      stop(solidDev)
      const oneDevPort = port++
      const oneDev = start(process.execPath, ["dev.mjs", "--port", String(oneDevPort)], one)
      const oneDevOrigin = `http://127.0.0.1:${oneDevPort}`
      const oneStart = await ready(oneDevOrigin, "/guide/part-0/page-1/", 600_000)
      report({
        host: "one",
        pages,
        mode: "dev",
        devStartMs: oneStart,
        hmr: await hmr(browser, oneDevOrigin, one),
        rssMiB: rss(oneDev.pid!),
      })
      stop(oneDev)
    }
  }
  await browser.close()
} finally {
  if (process.env.DOCS_KEEP_SCRATCH !== "1")
    await rm(scratch, { recursive: true, force: true, maxRetries: 10 }).catch(() =>
      console.error("Could not remove " + scratch),
    )
  else console.error("Kept " + resolve(scratch))
}
