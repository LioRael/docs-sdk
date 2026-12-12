import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises"
import type { Server } from "node:http"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import type { Manifest } from "vite"
import { brotliCompressSync, gzipSync } from "node:zlib"
import { chromium, expect, type Browser, type Page, type Request } from "@playwright/test"
import { installPacked, packedRelease } from "./packed-install.ts"
import { serve } from "./bench-static-server.mjs"

const serveStatic = serve as (root: string) => Promise<{ origin: string; server: Server }>
const scratch = await mkdtemp(join(tmpdir(), "docs-site-footprint-"))
const reportPath = process.env.DOCS_FOOTPRINT_REPORT
const assertBudgets = !process.env.DOCS_FOOTPRINT_RECORD_ONLY
const budget = JSON.parse(await readFile("tests/fixtures/site-bundle-budgets.json", "utf8")) as {
  version: number
  bootstrapGzip: number
  startupGzip: number
  startupRequests: number
  cssGzip: number
}
assert.equal(budget.version, 1)
const frameworks = ["solid", "react", "vue", "svelte"] as const
type Framework = (typeof frameworks)[number]

const components = {
  solid: [
    ".tsx",
    'export default () => <button onClick={e => { e.currentTarget.textContent = "Updated Solid" }}>Update Solid</button>',
  ],
  react: [
    ".tsx",
    'export default () => <button onClick={e => { e.currentTarget.textContent = "Updated React" }}>Update React</button>',
  ],
  vue: [
    ".vue",
    "<template><button @click=\"$event.target.textContent = 'Updated Vue'\">Update Vue</button></template>",
  ],
  svelte: [
    ".svelte",
    '<button onclick={e => { e.currentTarget.textContent = "Updated Svelte" }}>Update Svelte</button>',
  ],
} satisfies Record<Framework, string[]>

const dependencies = {
  solid: {},
  react: { react: "19.3.1", "react-dom": "19.3.1" },
  vue: { vue: "3.5.46", "@vitejs/plugin-vue": "6.1.0" },
  svelte: { svelte: "5.59.2", "@sveltejs/vite-plugin-svelte": "7.3.2" },
}
const scenarios: readonly (readonly [string, readonly Framework[]])[] = [
  ["minimal", []],
  ["markdown", []],
  ["react-site", []],
  ...frameworks.map((framework) => [framework, [framework]] as const),
  ["mixed", frameworks],
] as const

function size(bytes: Buffer | string) {
  return {
    raw: Buffer.byteLength(bytes),
    gzip: gzipSync(bytes).length,
    brotli: brotliCompressSync(bytes).length,
  }
}

const modulePattern = /\.(?:js|mjs)$/
const stylePattern = /\.css$/
const initialRoute = "/start/"

type Chunk = {
  file: string
  imports: string[]
  dynamicImports: string[]
  modules: Record<string, number>
}
const adapter = (framework: Framework) => `virtual:docs-${framework}-islands`
const optionalModules =
  /(?:assets\/(?:components|island-plan|examples|navigation-prefetch|api-request-panel|ask-ai|twoslash|image-zoom|diagrams|native-client)\.|\/dist\/islands\.|\/katex\/|\/mermaid\/|\/dist\/markdown(?:[.-]|\/))/
const searchModules = /assets\/search(?:-index|-command)?\.tsx?|node_modules\/@zbsearch\//

function staticFiles(graph: Manifest, entry: string): string[] {
  const files = new Set<string>()
  const seen = new Set<string>()
  const visit = (key: string) => {
    if (seen.has(key)) return
    seen.add(key)
    const chunk = graph[key]
    if (!chunk) return
    files.add("/" + chunk.file)
    for (const css of chunk.css ?? []) files.add("/" + css)
    for (const dependency of chunk.imports ?? []) visit(dependency)
  }
  visit(entry)
  return [...files]
}

async function tree(root: string) {
  const files = await readdir(root, { recursive: true, withFileTypes: true })
  return Promise.all(
    files
      .filter((entry) => entry.isFile())
      .map(async (file) => {
        const path = join(file.parentPath, file.name)
        return [path.slice(root.length + 1), (await stat(path)).size] as const
      }),
  )
}

async function observe(
  page: Page,
  url: string,
  multi: boolean,
  used: readonly Framework[],
  mixed: boolean,
  reactSite: boolean,
) {
  const requests: { path: string; type: string; at: number; transfer: number; status: number }[] =
    []
  const origin = new URL(url).origin
  const started = Date.now()
  const errors: string[] = []
  const pending = new Set<Request>()
  let activity = Date.now()
  page.on("request", (request) => {
    if (new URL(request.url()).origin === origin) {
      pending.add(request)
      activity = Date.now()
    }
  })
  const finish = (request: Request) => {
    if (pending.delete(request)) activity = Date.now()
  }
  page.on("requestfinished", finish)
  page.on("requestfailed", finish)
  page.on("pageerror", (error) => errors.push(error.message))
  page.on("response", (response) => {
    const target = new URL(response.url())
    if (origin !== target.origin) return
    requests.push({
      path: target.pathname,
      type: response.request().resourceType(),
      transfer: Number(response.headers()["content-length"]) || 0,
      at: Date.now() - started,
      status: response.status(),
    })
  })
  await page.coverage.startJSCoverage({ resetOnNavigation: false })
  await page.goto(url, { waitUntil: "networkidle" })
  await expect(page.getByRole("heading", { name: "Footprint start", exact: true })).toBeVisible()
  const idle = requests.length
  // Leave the page untouched through an additional idle window to catch scheduled startup work.
  await page.waitForTimeout(1500)
  const startup = requests.length
  const coverage = (await page.coverage.stopJSCoverage())
    .filter(({ url }) => url.startsWith(origin))
    .map(({ url, source = "", functions }) => {
      const ranges = functions
        .flatMap(({ ranges }) => ranges)
        .sort((a, b) => a.startOffset - b.startOffset || b.endOffset - a.endOffset)
      const stack: typeof ranges = []
      let offset = 0
      let executedSourceBytes = 0
      for (const range of ranges) {
        while (stack.length && stack.at(-1)!.endOffset <= range.startOffset) {
          const previous = stack.pop()!
          if (previous.count)
            executedSourceBytes += Buffer.byteLength(source.slice(offset, previous.endOffset))
          offset = previous.endOffset
        }
        if (stack.at(-1)?.count)
          executedSourceBytes += Buffer.byteLength(source.slice(offset, range.startOffset))
        stack.push(range)
        offset = range.startOffset
      }
      while (stack.length) {
        const previous = stack.pop()!
        if (previous.count)
          executedSourceBytes += Buffer.byteLength(source.slice(offset, previous.endOffset))
        offset = previous.endOffset
      }
      return {
        path: new URL(url).pathname,
        parsedSourceBytes: Buffer.byteLength(source),
        executedSourceBytes,
      }
    })
  const head = await page.evaluate(() => ({
    scripts: Array.from(
      document.head.querySelectorAll("script:not([type]), script[type=module]"),
      (script) => script.getAttribute("src") ?? script.textContent ?? "",
    ),
    inline: Array.from(
      document.querySelectorAll("script:not([type]):not([src]), script[type=module]:not([src])"),
      (script) => script.textContent ?? "",
    ),
    styles: Array.from(
      document.head.querySelectorAll('link[rel="stylesheet"]'),
      (link) => link.getAttribute("href") ?? "",
    ),
  }))
  let navigationEnd = startup
  const islandActivations: Partial<Record<Framework, typeof requests>> = {}
  if (multi) {
    await page.evaluate(() => {
      Reflect.set(window, "footprintNavigationSentinel", true)
    })
    await page.getByRole("link", { name: "Footprint target", exact: true }).last().click()
    await expect(page.getByRole("heading", { name: "Footprint target", exact: true })).toBeVisible()
    assert.equal(
      await page.evaluate(() => Reflect.get(window, "footprintNavigationSentinel") === true),
      true,
    )
    await expect.poll(() => pending.size === 0 && Date.now() - activity >= 500).toBe(true)
    navigationEnd = requests.length
    if (reactSite) {
      await expect(page.locator("article pre code")).toHaveText("echo ready")
      await expect(page.locator('[data-docs-toc] a[href="#sample-command"]').first()).toBeAttached()
    }
    for (const framework of used) {
      if (mixed && framework === "svelte") {
        await page.getByRole("link", { name: "French edition", exact: true }).click()
        await expect(page.getByRole("heading", { name: "Footprint French" })).toBeVisible()
      }
      const before = requests.length
      const name = framework[0]!.toUpperCase() + framework.slice(1)
      await page.locator(`[data-docs-component="${name}"]`).getByRole("button").click()
      await page.getByRole("button", { name: "Update " + name, exact: true }).click()
      await expect(page.getByRole("button", { name: "Updated " + name, exact: true })).toBeVisible()
      islandActivations[framework] = requests.slice(before)
    }
  }
  const searchStart = requests.length
  if (!multi) {
    await page.getByRole("button", { name: "Search", exact: true }).focus()
    await page.keyboard.press("ControlOrMeta+k")
    await page.keyboard.type("plain Markdown")
    const query = page.getByRole("combobox", { name: "Search query" })
    await expect(query).toHaveValue("plain Markdown")
    await expect(page.getByRole("option").first()).toBeVisible()
    await page.keyboard.press("Escape")
    await expect(page.getByRole("button", { name: "Search", exact: true })).toBeFocused()
  }
  assert.deepEqual(errors, [])
  return {
    head,
    cold: requests.slice(0, idle),
    afterIdle: requests.slice(idle, startup),
    navigation: requests.slice(startup, navigationEnd),
    activation: requests.slice(navigationEnd, searchStart),
    islandActivations,
    search: requests.slice(searchStart),
    coverage,
    timing: await page.evaluate(() =>
      performance.getEntriesByType("paint").map(({ name, startTime }) => ({ name, startTime })),
    ),
  }
}

let browser: Browser | undefined
try {
  const published = new Map(
    packedRelease(scratch, process.argv[2]).map(({ name, file }) => [name, file]),
  )
  const site = "@docs-sdk-dev/site"
  browser = await chromium.launch()
  const results: Record<string, unknown> = {}
  for (const [scenario, used] of scenarios) {
    const reactSite = scenario === "react-site"
    const project = join(scratch, scenario)
    await mkdir(join(project, "content"), { recursive: true })
    if (used.length) await mkdir(join(project, "site"))
    await writeFile(
      join(project, "package.json"),
      JSON.stringify({
        private: true,
        overrides: Object.fromEntries(
          [...published]
            .filter(([name]) => name !== site)
            .map(([name, file]) => [name, "file:" + file]),
        ),
        type: "module",
        dependencies: {
          [site]: "file:" + published.get(site),
          ...(reactSite
            ? {
                "@docs-sdk-dev/react": "file:" + published.get("@docs-sdk-dev/react"),
                ...dependencies.react,
              }
            : {
                "@docs-sdk-dev/solid": "file:" + published.get("@docs-sdk-dev/solid"),
                "@solidjs/vite-plugin": "3.0.1",
                "@solidjs/web": "2.0.5",
                "@ui-sdk/solid": "0.1.0-beta.24",
                "solid-js": "2.0.5",
              }),
          ...Object.fromEntries(
            used.flatMap((framework) => Object.entries(dependencies[framework])),
          ),
        },
      }),
    )
    installPacked(project, published)
    const installed = await tree(join(project, "node_modules"))
    const rootModules = join(project, "node_modules")
    const packageFiles = installed
      .filter(([path]) => /^(?:.*\/node_modules\/)?(?:@[^/]+\/)?[^/]+\/package\.json$/.test(path))
      .map(([path]) => path)
      .sort()
    const installation = {
      bytes: installed.reduce((total, [, bytes]) => total + bytes, 0),
      packages: Object.fromEntries(
        await Promise.all(
          packageFiles.map(async (path) => {
            const manifest = JSON.parse(await readFile(join(rootModules, path), "utf8")) as {
              name?: string
              version?: string
              dependencies?: Record<string, string>
              optionalDependencies?: Record<string, string>
              peerDependencies?: Record<string, string>
            }
            return [
              dirname(path),
              {
                name: manifest.name,
                version: manifest.version,
                dependencies: manifest.dependencies,
                optionalDependencies: manifest.optionalDependencies,
                peerDependencies: manifest.peerDependencies,
              },
            ] as const
          }),
        ),
      ),
    }
    if (assertBudgets) {
      const foreign = reactSite
        ? /^(?:@docs-sdk-dev\/solid|@solidjs\/|@ui-sdk\/solid|solid-js$)/
        : /^(?:@docs-sdk-dev\/react|react(?:-dom)?$)/
      if (!used.includes("react"))
        for (const { name } of Object.values(installation.packages))
          assert.ok(!name || !foreign.test(name), `${scenario} installs ${name}`)
    }
    if (reactSite)
      await writeFile(
        join(project, "docs.config.ts"),
        'export default { site: { renderer: "react" } }',
      )
    const declaration: string[] = []
    const tags: string[] = []
    for (const framework of used) {
      const name = framework[0]!.toUpperCase() + framework.slice(1)
      const [extension, content] = components[framework]
      const path = "site/" + framework + extension
      await writeFile(join(project, path), content)
      declaration.push(
        `defineComponent({ name: "${name}", ${framework === "solid" ? "" : `framework: "${framework}",`} web: "${path}", activation: "interaction", preload: "none", markdown: () => "Portable ${name} fallback." })`,
      )
      tags.push(`<${name} />`)
    }
    const mixed = scenario === "mixed"
    if (used.length) {
      const dimensions = mixed
        ? `import { defineDimensions } from "@docs-sdk-dev/core"
const dimensions = defineDimensions({
  locale: { values: ["en", "fr"], default: "en" },
  presentation: { kind: "preference", values: ["brief", { id: "extended", when: { locale: "fr" } }], default: "brief" },
})
`
        : ""
      await writeFile(
        join(project, "docs.config.ts"),
        `import { defineConfig, defineComponent } from "@docs-sdk-dev/site/config"
${dimensions}export default defineConfig({ ${mixed ? "dimensions, " : ""}components: [${declaration.join(", ")}] })
`,
      )
    }
    const multi = scenario !== "minimal"
    await writeFile(
      join(project, "content/start.md"),
      "# Footprint start\n\n## Reading\n\nA plain Markdown document.\n" +
        (multi ? "\n[Footprint target](/target/)\n" : ""),
    )
    if (multi)
      await writeFile(
        join(project, "content/target" + (used.length ? ".mdx" : ".md")),
        "# Footprint target\n\n## Target section\n\nAnother document.\n\n" +
          (reactSite ? "## Sample command\n\n```sh\necho ready\n```\n\n" : "") +
          (mixed
            ? tags.slice(0, -1).join("\n\n") + "\n\n[French edition](/locale/fr/target/)\n"
            : tags.join("\n\n")),
      )
    if (mixed) {
      await mkdir(join(project, "content/@locale=fr"))
      await writeFile(
        join(project, "content/@locale=fr/target.mdx"),
        "# Footprint French\n\n<Svelte />\n",
      )
    }
    const modes: Record<string, unknown> = {}
    for (const mode of ["ssg", "ssr"]) {
      execFileSync(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `import { buildSite } from "@docs-sdk-dev/site/build"; await buildSite(process.cwd(), { ssr: ${mode === "ssr"} })`,
        ],
        { cwd: project, stdio: "inherit", env: { ...process.env, DOCS_SDK_WEB_BUILD_GRAPH: "1" } },
      )
      const dist = join(project, "dist/site")
      const files = await tree(dist)
      if (scenario === "minimal" || scenario === "markdown") {
        assert.ok(files.some(([path]) => path.startsWith("assets/Inter-")))
        assert.ok(!files.some(([path]) => path.startsWith("assets/Geist-")))
      }
      const assets: Record<string, ReturnType<typeof size>> = Object.fromEntries(
        await Promise.all(
          files
            .filter(([path]) => modulePattern.test(path) || stylePattern.test(path))
            .map(async ([path]) => ["/" + path, size(await readFile(join(dist, path)))] as const),
        ),
      )
      const buildCache = join(project, ".docs-sdk/cache/web")
      const [manifestPath] = (await readdir(buildCache, { recursive: true })).filter((path) =>
        path.endsWith("public/.vite/manifest.json"),
      )
      const graph = JSON.parse(await readFile(join(buildCache, manifestPath!), "utf8")) as Manifest
      const cached = join(buildCache, dirname(dirname(dirname(manifestPath!))))
      const graphs = Object.fromEntries(
        await Promise.all(
          ["client", "server", "native"].map(async (target) => {
            const path = join(cached, "server", "graph-" + target + ".json")
            const source = await readFile(path, "utf8").catch((error: NodeJS.ErrnoException) => {
              if (error.code !== "ENOENT") throw error
            })
            return [target, source ? (JSON.parse(source) as Chunk[]) : []] as const
          }),
        ),
      )
      const publishedModules = graphs.client!.flatMap(({ modules }) => Object.keys(modules))
      const [entry] = Object.entries(graph)
        .filter(([, chunk]) => chunk.isEntry)
        .map(([key]) => key)
      assert.ok(entry)
      const staticClosure = staticFiles(graph, entry)
      const host =
        mode === "ssg"
          ? await (async () => {
              const { origin, server } = await serveStatic(dist)
              return { url: origin, close: () => server.close() }
            })()
          : await (
              (await import(
                pathToFileURL(join(project, "node_modules/@docs-sdk-dev/site/dist/site-server.js"))
                  .href
              )) as typeof import("@docs-sdk-dev/site/server")
            ).serveSite(project, { host: "127.0.0.1", port: 0 })
      const page = await browser.newPage()
      try {
        const evidence = await observe(
          page,
          new URL(initialRoute, host.url).href,
          multi,
          used,
          mixed,
          reactSite,
        )
        const startup = [...evidence.cold, ...evidence.afterIdle]
        function totalsFor(filter: RegExp) {
          const paths = [
            ...new Set(startup.map(({ path }) => path).filter((path) => filter.test(path))),
          ]
          const bytes = paths.map((path) => {
            const asset = assets[path]
            assert.ok(asset, "Downloaded asset is missing from the publication: " + path)
            return asset
          })
          return {
            requests: startup.filter(({ path }) => filter.test(path)).length,
            raw: bytes.reduce((total, asset) => total + asset.raw, 0),
            gzip: bytes.reduce((total, asset) => total + asset.gzip, 0),
            brotli: bytes.reduce((total, asset) => total + asset.brotli, 0),
          }
        }
        const totals = { js: totalsFor(modulePattern), css: totalsFor(stylePattern) }
        const inline = evidence.head.inline.filter(Boolean).map(size)
        const inlineGzip = inline.reduce((sum, script) => sum + script.gzip, 0)
        const bootstrapGzip = assets["/" + graph[entry]!.file]!.gzip
        console.log(scenario, mode, { ...totals, inlineGzip, bootstrapGzip })
        if (assertBudgets && reactSite) {
          assert.ok(evidence.navigation.length > 0, "Missing React Site navigation evidence")
          assert.ok(!startup.some(({ status }) => status >= 400))
          assert.ok(bootstrapGzip <= budget.bootstrapGzip, "React Site bootstrap gzip exceeded")
          assert.ok(
            totals.js.gzip + inlineGzip <= budget.startupGzip,
            "React Site startup JS gzip exceeded",
          )
          assert.ok(
            totals.js.requests <= budget.startupRequests,
            "React Site startup JS requests exceeded",
          )
          assert.ok(totals.css.gzip <= budget.cssGzip, "React Site startup CSS gzip exceeded")

          for (const module of [
            ...publishedModules,
            ...graphs.server!.flatMap((chunk) => Object.keys(chunk.modules)),
          ])
            assert.ok(
              !/node_modules\/(?:@solidjs\/|(?:@docs-sdk-dev|@ui-sdk)\/solid\/|solid-js\/)/.test(
                module,
              ),
              module,
            )
        }
        if (assertBudgets && !reactSite) {
          assert.ok(graphs.client!.length, "Missing Rolldown module attribution")
          for (const framework of frameworks) {
            const adapterFiles = graphs
              .client!.filter(({ modules }) =>
                Object.keys(modules).some((module) => module.includes(adapter(framework))),
              )
              .map(({ file }) => "/" + file)
            assert.equal(
              adapterFiles.length > 0,
              used.includes(framework),
              `${scenario} emits ${framework}`,
            )
            assert.ok(
              ![...startup, ...evidence.navigation].some(({ path }) => adapterFiles.includes(path)),
            )
            if (used.includes(framework)) {
              assert.ok(
                evidence.islandActivations[framework]?.some(({ path }) =>
                  adapterFiles.includes(path),
                ),
              )
              for (const other of frameworks.filter((item) => item !== framework))
                assert.ok(
                  !evidence.islandActivations[other]?.some(({ path }) =>
                    adapterFiles.includes(path),
                  ),
                )
            }
            if (!used.includes(framework) && framework !== "solid") {
              const pattern = new RegExp(`node_modules/(?:@${framework}/|${framework}(?:-dom)?/)`)
              assert.ok(!publishedModules.some((module) => pattern.test(module)))
            }
          }
          const downloaded = new Set(startup.map(({ path }) => path))
          const startupModules = graphs
            .client!.filter(({ file }) => downloaded.has("/" + file))
            .flatMap(({ modules }) => Object.keys(modules))
          assert.ok(
            !startupModules.some(
              (module) => searchModules.test(module) || optionalModules.test(module),
            ),
          )
          assert.ok(!startup.some(({ path }) => path.startsWith("/search/")))
          assert.ok(!startup.some(({ status }) => status >= 400))
          if (used.length === 0) {
            assert.ok(!publishedModules.some((module) => optionalModules.test(module)))
            assert.ok(bootstrapGzip <= budget.bootstrapGzip, `Bootstrap: ${bootstrapGzip} B gzip`)
            assert.ok(totals.js.gzip + inlineGzip <= budget.startupGzip, "Startup JS gzip exceeded")
            assert.ok(totals.js.requests <= budget.startupRequests, "Startup JS requests exceeded")
            assert.ok(totals.css.gzip <= budget.cssGzip, "Startup CSS gzip exceeded")
          }
        }
        modes[mode] = {
          publicationFiles: Object.fromEntries(files),
          assets,
          graph,
          graphs,
          staticClosure,
          ...evidence,
          totals,
          inlineGzip,
          bootstrapGzip,
        }
      } finally {
        await page.close()
        await host.close()
      }
    }
    results[scenario] = { installation, ...modes }
    if (reportPath) await writeFile(reportPath, JSON.stringify(results, null, 2) + "\n")
  }
} finally {
  await browser?.close()
  if (process.env.DOCS_FOOTPRINT_KEEP) console.log("Fixture projects:", scratch)
  else await rm(scratch, { recursive: true, force: true })
}
