import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { tmpdir, cpus, loadavg } from "node:os"
import { buildSite } from "../../packages/cli/dist/operations.js"
import { createPageAssemblyCache } from "../../packages/node/dist/project.js"
import { createProjectionCache } from "@docs-sdk-dev/core"

const base = fileURLToPath(new URL("../../", import.meta.url))
const [action, param, mode] = process.argv.slice(2)
const prose = "# Guides\n\nDetails about the API.\n"
if (action === "worker") {
  const assemblies = createPageAssemblyCache({ cacheSources: mode === "reuse" })
  const projections = createProjectionCache(),
    providers = new Map(),
    rows = []
  const notes = join(param, "content/pages/guide/index.md")
  await writeFile(notes, prose)
  for (const phase of ["cold", "unrelated-edit", "warm"]) {
    if (phase === "unrelated-edit") await writeFile(notes, prose + "\nUpdated operator notes.\n")
    const loadAverage = loadavg()[0],
      cpu = process.cpuUsage(),
      start = performance.now(),
      before = assemblies.sources?.stats()
    const result = await buildSite(param, projections, providers, assemblies)
    const elapsed = performance.now() - start,
      usage = process.cpuUsage(cpu)
    const after = assemblies.sources?.stats()
    const manifest = /** @type {import("@docs-sdk-dev/reader").Manifest} */ (
      JSON.parse(await readFile(join(param, result.directory, "manifest.json"), "utf8"))
    )
    const counts = Object.fromEntries(
      [...new Set(manifest.documents.map((doc) => doc.identity.scope))].map(
        (scope) =>
          /** @type {const} */ ([
            scope,
            manifest.documents.filter((doc) => doc.identity.scope === scope).length,
          ]),
      ),
    )
    assert.equal(counts.widgets, 16)
    assert.equal(counts.operations, 24)
    assert.equal(counts.packages, 1)
    assert.equal(counts.guides, 1)
    if (mode === "reuse") assert.equal(after.hits - before.hits, phase === "cold" ? 0 : 3)
    rows.push({
      phase,
      systemLoad1m: +loadAverage.toFixed(2),
      wallMs: +elapsed.toFixed(1),
      cpuMs: +((usage.user + usage.system) / 1000).toFixed(1),
      rssMiB: +(process.memoryUsage().rss / 1048576).toFixed(1),
      maxRssMiB: +(process.resourceUsage().maxRSS / 1024).toFixed(1),
      ...(after && {
        sourceHits: after.hits - before.hits,
        sourceLoads: after.loads - before.loads,
      }),
      counts,
      inventoryRevision: result.inventoryRevision,
    })
  }
  console.log(JSON.stringify(rows))
} else {
  const output = resolve(action ?? ".docs-sdk/source-cache-results.json")
  await mkdir(dirname(output), { recursive: true })
  const root = await mkdtemp(join(tmpdir(), "docs-source-perf-"))
  try {
    for (const dir of [
      "node_modules",
      "content/pages/guide",
      "packages/widgets",
      "packages/service",
      "packages/shared",
    ])
      await mkdir(join(root, dir), { recursive: true })
    await symlink(
      resolve(base, "node_modules/@docs-sdk-dev"),
      join(root, "node_modules/@docs-sdk-dev"),
      "dir",
    )
    await symlink(
      resolve(base, "node_modules/typescript"),
      join(root, "node_modules/typescript"),
      "dir",
    )
    await symlink(join(root, "packages/shared"), join(root, "node_modules/shared-package"), "dir")
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ type: "module", workspaces: ["packages/*"] }),
    )
    await writeFile(
      join(root, "packages/shared/package.json"),
      JSON.stringify({ name: "shared-package", version: "1.0.0", types: "index.d.ts" }),
    )
    await writeFile(
      join(root, "packages/shared/index.d.ts"),
      "export interface Props { title: string }\nexport declare function Badge(props: Props): any;",
    )
    await writeFile(
      join(root, "packages/widgets/index.tsx"),
      Array.from(
        { length: 16 },
        (_, i) =>
          "export function Widget" +
          i +
          "(props: { label: string }) { return <span>{props.label}</span> }",
      ).join("\n"),
    )
    await writeFile(
      join(root, "packages/service/api.json"),
      JSON.stringify({
        openapi: "3.0.3",
        info: { title: "Catalog", version: "1" },
        paths: Object.fromEntries(
          Array.from({ length: 24 }, (_, i) => [
            "/item" + i,
            {
              get: { operationId: "item" + i, responses: { 200: { description: "Result " + i } } },
            },
          ]),
        ),
      }),
    )
    await writeFile(
      join(root, "docs.config.ts"),
      `import { source } from "@docs-sdk-dev/core"
import { components, componentTemplate } from "@docs-sdk-dev/typescript"
import { openapi, apiTemplate } from "@docs-sdk-dev/openapi"
import { publish } from "@docs-sdk-dev/node/config"
const widgets = components({ entry: "packages/widgets/index.tsx" })
const badge = components({ entry: source.package("shared-package", { version: "1.0.0", export: "Badge" }) })
const api = openapi("packages/service/api.json")
export default { publication: { targets: [publish.markdown(), publish.semantic(), publish.search()] }, collections: [
  { id: "widgets", from: widgets, template: componentTemplate() },
  { id: "packages", from: badge, template: componentTemplate() },
  { id: "operations", from: api, template: apiTemplate() },
  { id: "guides", from: api, where: data => data.operation.operationId === "item0", template: apiTemplate() },
] }`,
    )
    const results = []
    for (let round = 1; round <= 4; round++)
      for (const arm of round % 2 ? ["reuse", "control"] : ["control", "reuse"]) {
        await rm(join(root, ".docs-sdk"), { recursive: true, force: true })
        await rm(join(root, "dist"), { recursive: true, force: true })
        const run = spawnSync(
          process.execPath,
          [fileURLToPath(import.meta.url), "worker", root, arm],
          {
            encoding: "utf8",
            cwd: base,
            env: { ...process.env, DOCS_SDK_PROJECTION_CACHE: "off", DOCS_SDK_INDEX_CACHE: "off" },
            timeout: 180000,
          },
        )
        assert.equal(run.status, 0, run.stderr || run.error?.message)
        const phases = /** @type {{ wallMs: number, inventoryRevision: string }[]} */ (
          JSON.parse(run.stdout)
        )
        results.push({ round, arm, phases })
        console.error(
          round,
          arm,
          phases.map((item) => item.wallMs),
        )
      }
    for (const index of [0, 1, 2])
      assert.equal(new Set(results.map((item) => item.phases[index].inventoryRevision)).size, 1)
    assert.notEqual(results[0].phases[0].inventoryRevision, results[0].phases[1].inventoryRevision)
    assert.equal(results[0].phases[1].inventoryRevision, results[0].phases[2].inventoryRevision)
    const revision = spawnSync("git", ["rev-parse", "HEAD"], {
      cwd: base,
      encoding: "utf8",
    }).stdout.trim()
    await writeFile(
      output,
      JSON.stringify(
        {
          revision,
          node: process.version,
          platform: process.platform,
          arch: process.arch,
          cpu: cpus()[0].model,
          logicalCpus: cpus().length,
          results,
        },
        null,
        2,
      ) + "\n",
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}
