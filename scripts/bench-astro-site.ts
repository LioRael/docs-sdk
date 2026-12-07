import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { gzipSync } from "node:zlib"
import { chromium, type Browser } from "@playwright/test"
import { startAstroSite, startNodeSite } from "../tests/fixtures/astro-site.js"
import { referenceRoute } from "../tests/fixtures/reference-publication.js"
import { writeSiteRendererProject } from "../tests/fixtures/site-renderer-project.js"
import { installPacked, packedRelease } from "./packed-install.js"

const root = resolve(".docs-sdk")
const cli = resolve("packages/site/dist/cli.js")
const rounds = Number(process.env.DOCS_ASTRO_BENCH_ROUNDS ?? 3)
const install = process.env.DOCS_ASTRO_BENCH_INSTALL === "1"
assert.ok(Number.isSafeInteger(rounds) && rounds >= 0 && (rounds > 0 || install))
await mkdir(root, { recursive: true })
const scratch = await mkdtemp(join(root, "bench-astro-site-"))

function build(project: string) {
  const start = performance.now()
  execFileSync(process.execPath, [cli, "build", "--ssr", "--root", project], { stdio: "ignore" })
  return performance.now() - start
}

async function measureTree(root: string) {
  const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter((entry) =>
    entry.isFile(),
  )
  let bytes = 0
  let packages = 0
  for (const file of files) {
    bytes += (await stat(join(file.parentPath, file.name))).size
    if (file.name === "package.json" && /\/node_modules\/(?:@[^/]+\/)?[^/]+$/.test(file.parentPath))
      packages++
  }
  return { bytes, files: files.length, packages }
}

async function measureSsr(origin: string) {
  const samples: number[] = []
  for (let attempt = 0; attempt < 21; attempt++) {
    const start = performance.now()
    const response = await fetch(new URL(referenceRoute, origin))
    assert.equal(response.status, 200)
    assert.match(await response.text(), /The documented options belong to the publication/)
    if (attempt) samples.push(performance.now() - start)
  }
  return samples
}

async function measureReading(browser: Browser, origin: string) {
  const page = await browser.newPage()
  try {
    const scriptBytes = new Map<string, Promise<{ raw: number; gzip: number }>>()
    page.on("response", (response) => {
      if (response.request().resourceType() === "script" && response.ok()) {
        scriptBytes.set(
          new URL(response.url()).pathname,
          response.body().then((bytes) => ({
            raw: bytes.length,
            gzip: gzipSync(bytes).length,
          })),
        )
      }
    })
    const start = performance.now()
    await page.goto(new URL(referenceRoute, origin).href, { waitUntil: "domcontentloaded" })
    await page.getByRole("tab", { name: "Advanced", exact: true }).waitFor()
    const initialMs = performance.now() - start
    await page.waitForLoadState("networkidle")
    const initialScripts = await Promise.all(scriptBytes.values())
    const tab = performance.now()
    await page.getByRole("tab", { name: "Advanced", exact: true }).click()
    await page.getByRole("heading", { name: "Overrides", exact: true }).waitFor()
    const tabMs = performance.now() - tab

    const navigation = performance.now()
    await page.getByRole("main").getByRole("link", { name: "Alpine station", exact: true }).click()
    await page.getByRole("heading", { name: "Alpine station", exact: true, level: 1 }).waitFor()
    const navigationMs = performance.now() - navigation

    const activations: Record<string, number> = {}
    await page.goto(new URL("/counters/", origin).href)
    for (const framework of ["Vue", "Svelte"]) {
      const begin = performance.now()
      await page
        .getByRole("button", { name: new RegExp("Open " + framework + "Counter", "i") })
        .click()
      await page.getByRole("button", { name: framework + " count 0" }).click()
      await page.getByRole("button", { name: framework + " count 1" }).waitFor()
      activations[framework] = performance.now() - begin
    }
    return { initialMs, tabMs, navigationMs, activations, initialScripts }
  } finally {
    await page.close()
  }
}

async function measureDev(project: string, variant: "site" | "astro") {
  await writeSiteRendererProject(project, "react")
  const host =
    variant === "site" ? await startNodeSite(project, "dev") : await startAstroSite(project, "dev")
  try {
    const url = new URL(referenceRoute, host.url)
    assert.equal((await fetch(url)).status, 200)
    const file = join(project, "content/pages/guide/reference.mdx")
    const before = await readFile(file, "utf8")
    const begin = performance.now()
    await writeFile(file, before + "\nThe incremental weather report is ready.\n")
    while (performance.now() - begin < 90_000) {
      if ((await (await fetch(url)).text()).includes("The incremental weather report is ready."))
        return { startupMs: host.startupMs, editToResponseMs: performance.now() - begin }
      await delay(30)
    }
    throw new Error("The edited documentation did not reach " + variant)
  } finally {
    await host.close()
  }
}

async function installations() {
  const archives = new Map(packedRelease(scratch).map(({ name, file }) => [name, file]))
  const pkg = (name: string) => "file:" + archives.get(name)
  const dependencies = {
    "@docs-sdk-dev/cli": pkg("@docs-sdk-dev/cli"),
    "@docs-sdk-dev/site": pkg("@docs-sdk-dev/site"),
    "@docs-sdk-dev/react": pkg("@docs-sdk-dev/react"),
    react: "19.3.1",
    "react-dom": "19.3.1",
    vue: "3.5.46",
    "@vitejs/plugin-vue": "6.1.0",
    svelte: "5.59.2",
    "@sveltejs/vite-plugin-svelte": "7.3.2",
  }
  for (const variant of ["site", "astro"] as const) {
    const project = join(scratch, "install-" + variant)
    await mkdir(project)
    await writeFile(
      join(project, "package.json"),
      JSON.stringify({
        private: true,
        type: "module",
        overrides: Object.fromEntries([...archives].map(([name, file]) => [name, "file:" + file])),
        dependencies: {
          ...dependencies,
          ...(variant === "astro" && { astro: "7.4.14", "@astrojs/node": "11.1.15" }),
        },
      }),
    )
    installPacked(project, archives)
    console.log(
      JSON.stringify({ variant, installation: await measureTree(join(project, "node_modules")) }),
    )
  }
}

let browser: Browser | undefined
try {
  if (install) await installations()
  if (rounds) browser = await chromium.launch()
  for (let round = 0; round < rounds; round++) {
    if (!browser) throw new Error("Chromium is required for the comparison.")
    const order = round % 2 ? (["astro", "site"] as const) : (["site", "astro"] as const)
    for (const variant of order) {
      const project = join(scratch, variant + "-" + round)
      await writeSiteRendererProject(project, "react")
      const siteBuildMs = build(project)
      const host =
        variant === "site"
          ? await startNodeSite(project, "start")
          : await startAstroSite(project, "server")
      try {
        const run = {
          round,
          variant,
          node: process.versions.node,
          siteBuildMs,
          adapterBuildMs: "buildMs" in host ? host.buildMs : 0,
          startupMs: host.startupMs,
          ssrMs: await measureSsr(host.url),
          browser: await measureReading(browser, host.url),
          staticOutput: await measureTree(join(project, "dist/site")),
          adapterOutput: "output" in host ? await measureTree(String(host.output)) : undefined,
        }
        console.log(JSON.stringify(run))
        const dev = await measureDev(project + "-dev", variant)
        console.log(JSON.stringify({ round, variant, dev }))
      } finally {
        await host.close()
      }
    }
  }
} finally {
  await browser?.close()
  await rm(scratch, { recursive: true, force: true })
}
