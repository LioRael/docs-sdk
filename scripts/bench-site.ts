import * as core from "@docs-sdk-dev/core"
import {
  createSemanticShardEncoder,
  createSearchRecordBuilder,
  createProjectionCache,
  type ProviderCache,
} from "@docs-sdk-dev/core"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createInterface } from "node:readline"
import { prepareMetadata } from "../packages/node/src/metadata-publication.ts"
import { parseArgs } from "node:util"
import { performance } from "node:perf_hooks"
import { existsSync } from "node:fs"
import { appendFile, cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import {
  digest,
  capture,
  createPageAssemblyCache,
  loadProject,
  project,
} from "../packages/node/src/project.ts"
import { publish, siteSettings, withWeb, writeOutputs } from "../packages/cli/src/web.ts"

/**
 * Site build benchmark: copies the sample project, adds N generated Markdown guides, and times each phase of a real
 * build. It reports build phases and the work reused after one source edit.
 */
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    "verify-clean": { type: "boolean", default: false },
    "fixture-root": { type: "string" },
    "step-stdin": { type: "string" },
    sidebar: { type: "string", default: "section" },
    "group-size": { type: "string", default: "100" },
  },
})
const sidebar = values.sidebar
if (sidebar !== "section" && sidebar !== "all" && sidebar !== "window" && sidebar !== "auto")
  throw new Error("Use --sidebar section, all, window or auto.")
const groupSize = Number(values["group-size"])
if (!Number.isSafeInteger(groupSize) || groupSize < 1)
  throw new Error("Use a positive integer for --group-size.")
const sizes = positionals.map(Number)
if (!sizes.length || sizes.some((size) => !Number.isSafeInteger(size) || size < 0 || size > 10000))
  throw new Error("Use page counts from 0 to 10000.")
const checkout = process.cwd()
const corpus = resolve(values["fixture-root"] ?? checkout)
const sample = existsSync(resolve(corpus, "apps/playground/docs.config.ts"))
  ? resolve(corpus, "apps/playground")
  : corpus
await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })

for (const size of sizes) {
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/bench-site-"))
  try {
    await Promise.all(
      ["docs.config.ts", "content", "site", "package.json", "bun.lock", "packages/cli/src"].map(
        (file) =>
          cp(
            resolve(["docs.config.ts", "content", "site"].includes(file) ? sample : corpus, file),
            resolve(root, file),
            { recursive: true },
          ),
      ),
    )
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    for (let index = 0; index < size; index++) {
      const folder = resolve(root, `content/pages/generated/part-${Math.floor(index / groupSize)}`)
      if (index % groupSize === 0) await mkdir(folder, { recursive: true })
      await writeFile(
        resolve(folder, `page-${index}.md`),
        [
          `# Feature ${index}`,
          "",
          `Page ${index} explains how to configure feature ${index} for a production deployment.`,
          "",
          "## Options",
          "",
          "| Option | Default | Description |",
          "| --- | --- | --- |",
          `| \`enabled\` | \`true\` | Turns feature ${index} on. |`,
          `| \`retries\` | \`3\` | Attempts before giving up. |`,
          "",
          "## Example",
          "",
          "```ts",
          `configure({ feature: ${index}, enabled: true })`,
          "```",
          "",
        ].join("\n"),
      )
    }
    const definition = resolve(root, "content/settings.ts")
    await appendFile(
      definition,
      `\nObject.assign(site.navigation, { sidebar: ${JSON.stringify(sidebar)} });\n`,
    )

    const phases: Record<string, number> = {}
    const cpuMs: Record<string, number> = {}
    const time = async <T>(label: string, run: () => Promise<T>) => {
      const cpu = process.cpuUsage()
      const start = performance.now()
      const result = await run()
      const spent = process.cpuUsage(cpu)
      cpuMs[label] = Number(((spent.user + spent.system) / 1000).toFixed(1))
      phases[label] = Number((performance.now() - start).toFixed(1))
      return result
    }
    const snapshot = await time("capture", () => capture(root))
    const loaded = await time("load project", () => loadProject(root, snapshot))
    const assemblies = createPageAssemblyCache()
    // The same benchmark can run against a baseline that predates the manifest cache.
    const manifest = core.createManifestBuilder?.()
    const semantic = createSemanticShardEncoder({ digest })
    const search = createSearchRecordBuilder()
    const projections = createProjectionCache()
    const documents = await time("compile", () =>
      project(snapshot, loaded, undefined, projections, assemblies).compile(),
    )
    const site = siteSettings(loaded.site)
    const metadata = await time("metadata", () =>
      prepareMetadata({
        documents,
        root,
        snapshot,
        definition: loaded,
        site: { name: site.title, root: site.root, image: site.image },
      }),
    )
    await time("vite builds + outputs (no publish)", () =>
      withWeb(root, snapshot, documents, async (web) => {
        await time("render, index and write outputs", () =>
          writeOutputs(web.output, documents, "bench", web, {
            snapshot,
            metadata,
            contracts: loaded.contracts,
            site: loaded.site,
          }),
        )
      }),
    )
    phases["vite builds"] = Number(
      (
        phases["vite builds + outputs (no publish)"]! - phases["render, index and write outputs"]!
      ).toFixed(1),
    )
    delete phases["vite builds + outputs (no publish)"]
    cpuMs["vite builds"] = Number(
      (
        cpuMs["vite builds + outputs (no publish)"]! - cpuMs["render, index and write outputs"]!
      ).toFixed(1),
    )
    delete cpuMs["vite builds + outputs (no publish)"]
    await time("full publish (same inputs)", () =>
      publish(root, snapshot, documents, { contracts: loaded.contracts, site: loaded.site }),
    )
    // Measure the published HTML of the same document set as the timed build, including both responsive menu copies.
    let htmlBytes = 0,
      sidebarBytes = 0,
      largestSidebarBytes = 0
    for (const document of documents) {
      const html = await readFile(
        resolve(root, "dist/site", "." + document.route, "index.html"),
        "utf8",
      )
      const menu = /<nav\b[^>]* data-slot="docs-sidebar"[^>]*>[\s\S]*?<\/nav>/.exec(html)
      if (!menu) throw new Error(`Missing default sidebar at ${document.route}`)
      const bytes = Buffer.byteLength(menu[0])
      htmlBytes += Buffer.byteLength(html)
      sidebarBytes += bytes
      largestSidebarBytes = Math.max(largestSidebarBytes, bytes)
    }
    const providers: ProviderCache = new Map()
    async function rebuild(label: string) {
      const beforeShards = semantic.stats()
      const previousSearch = search.stats()
      const previousPages = assemblies.stats()
      const previousCollections = assemblies.collectionStats()
      const before = projections.stats()
      const result = await time(label, () =>
        buildSite(root, projections, providers, assemblies, {
          manifest,
          search: search.records,
          semantic: semantic.encode,
        }),
      )
      const after = projections.stats()
      return {
        collections: {
          reused: assemblies.collectionStats().reused - previousCollections.reused,
          compiled: assemblies.collectionStats().compiled - previousCollections.compiled,
        },
        shards: {
          encoded: semantic.stats().encoded - beforeShards.encoded,
          reused: semantic.stats().reused - beforeShards.reused,
        },
        search: {
          reused: search.stats().reused - previousSearch.reused,
          parsed: search.stats().parsed - previousSearch.parsed,
        },
        pages: {
          reused: assemblies.stats().reused - previousPages.reused,
          compiled: assemblies.stats().compiled - previousPages.compiled,
        },
        reused: after.hits - before.hits,
        compiled: after.misses - before.misses,
        webCache: result.webCache,
      }
    }
    const warm = await rebuild("warm rebuild")
    let changed
    const steps = values["step-stdin"]
    if (steps !== undefined) {
      if (!size || sizes.length !== 1 || !["edit", "warm", "clean"].includes(steps))
        throw new Error("--step-stdin expects edit, warm or clean and one positive page count.")
      const lines = createInterface({ input: process.stdin })
      console.log(JSON.stringify({ event: "ready", documents: documents.length }))
      for await (const line of lines) {
        if (steps === "edit")
          await appendFile(
            resolve(root, "content/pages/generated/part-0/page-0.md"),
            "\n" + line + "\n",
          )
        if (steps === "clean") {
          await rm(resolve(root, "dist"), { recursive: true, force: true })
          await rm(resolve(root, ".docs-sdk"), { recursive: true, force: true })
          await time("step", () => buildSite(root))
        } else changed = await rebuild("step")
        console.log(
          JSON.stringify({
            event: "step",
            kind: steps,
            ms: phases.step,
            cpuMs: cpuMs.step,
            changed,
          }),
        )
      }
    } else if (size > 0) {
      await appendFile(
        resolve(root, "content/pages/generated/part-0/page-0.md"),
        "\nUpdated benchmark instructions.\n",
      )
      changed = await rebuild("one-page rebuild")
    }
    let cleanInventory: string | undefined
    if (values["verify-clean"]) {
      const incremental = await readFile(resolve(root, "dist/site/artifacts.json"))
      // Only disposable benchmark output and cache directories are removed.
      await rm(resolve(root, "dist"), { recursive: true, force: true })
      await rm(resolve(root, ".docs-sdk"), { recursive: true, force: true })
      const clean = await time("clean rebuild", () => buildSite(root))
      if (!incremental.equals(await readFile(resolve(root, "dist/site/artifacts.json"))))
        throw new Error("Incremental and clean inventories differ.")
      cleanInventory = clean.inventoryRevision
    }
    console.log(
      JSON.stringify({
        cleanInventory,
        pages: size,
        groupSize,
        sidebar,
        documents: documents.length,
        htmlBytes,
        sidebarBytes,
        largestSidebarBytes,
        ms: phases,
        cpuMs,
        warm,
        changed,
        rssMiB: Number((process.memoryUsage().rss / 1048576).toFixed(1)),
        peakRssMiB: Number((process.resourceUsage().maxRSS / 1024).toFixed(1)),
      }),
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}
