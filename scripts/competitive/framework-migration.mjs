import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, stat, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { applyMigration, migrateDocumentation } from "../../packages/cli/dist/migrate.js"
import { buildSite } from "../../packages/cli/dist/operations.js"

const repo = fileURLToPath(new URL("../../", import.meta.url))
const pins = /** @type {Record<string, { sha: string, repo: string, tag: string }>} */ (
  JSON.parse(await readFile(join(repo, "tests/fixtures/framework-migrations/pins.json"), "utf8"))
)
/** @type {Record<string, { source: string, base: string, extras: string[] }>} */
const policy = {
  mintlify: { source: "docs", base: "/", extras: [] },
  docusaurus: {
    source: "website/docs",
    base: "/docs",
    extras: ["website/sidebars.js", "website/sidebars.ts"],
  },
  starlight: { source: "docs/src/content/docs", base: "/", extras: ["docs/astro.config.mjs"] },
  vitepress: { source: "docs/en", base: "/", extras: ["docs/.vitepress"] },
  nextra: { source: "docs/app", base: "/", extras: [] },
}

const [from, checkout, output] = process.argv.slice(2)
if (!Object.hasOwn(policy, from) || !checkout)
  throw Error(
    "Use node scripts/competitive/framework-migration.mjs <framework> <pinned-checkout> [receipt.json]",
  )
const pin = pins[from],
  settings = policy[from]
const revision = execFileSync("git", ["-C", checkout, "rev-parse", "HEAD"], {
  encoding: "utf8",
}).trim()
if (revision !== pin.sha) throw Error("Expected upstream commit " + pin.sha)
const paths = [settings.source, ...settings.extras]
const changed = execFileSync(
  "git",
  ["-C", checkout, "status", "--porcelain", "--untracked-files=all", "--", ...paths],
  { encoding: "utf8" },
).trim()
if (changed) throw Error("The selected corpus differs from its upstream commit.")
const expected = execFileSync(
  "git",
  ["-C", checkout, "ls-tree", "-r", "--name-only", "HEAD", "--", ...paths],
  { encoding: "utf8" },
)
  .trim()
  .split("\n")
  .filter(Boolean)
for (const path of expected) await stat(join(checkout, path))
const root = await mkdtemp(join(tmpdir(), "docs-framework-corpus-" + from + "-"))
for (const path of [settings.source, ...settings.extras]) {
  const present = await stat(join(checkout, path)).catch((error) => {
    if (error.code !== "ENOENT") throw error
  })
  if (present) {
    await mkdir(join(root, dirname(path)), { recursive: true })
    await cp(join(checkout, path), join(root, path), { recursive: true })
  }
}
const input = { from, source: settings.source, scope: "reference", sourceBasePath: settings.base }
const plan = await migrateDocumentation(root, input)
/** @type {Record<string, number>} */
const counts = {}
for (const row of plan.diagnostics) counts[row.code] = (counts[row.code] ?? 0) + 1
const receipt = {
  framework: from,
  repository: pin.repo,
  tag: pin.tag,
  revision,
  source: settings.source,
  planRevision: plan.planRevision,
  summary: plan.summary,
  diagnostics: counts,
  skipped: plan.skipped.map((entry) => ({
    ...entry,
    findings: plan.diagnostics
      .filter((row) => row.severity === "error" && row.source === entry.file)
      .map(({ code, line, message }) => ({ code, line, message })),
  })),
  pages: plan.pages.map(({ file, route, oldUrl }) => ({ file, route, oldUrl })),
  build: null,
}
try {
  await applyMigration(root, { ...input, expectedPlan: plan.planRevision })
  await symlink(join(repo, "node_modules"), join(root, "node_modules"), "dir")
  await writeFile(
    join(root, "docs.config.ts"),
    'import {migratedRedirects,migratedNavigation} from "./content/pages/reference/redirects.ts";export default {redirects:migratedRedirects,site:{navigation:{views:{sidebar:migratedNavigation}}}}',
  )
  const site = await buildSite(root)
  const out = join(root, site.directory)
  const manifest = /** @type {import("@docs-sdk-dev/reader").Manifest} */ (
    JSON.parse(await readFile(join(out, "manifest.json"), "utf8"))
  )
  const documents = new Map(manifest.documents.map((doc) => [doc.route, doc]))
  const skipped = new Set(plan.skipped.map((entry) => entry.file))
  const ready = plan.pages.filter((page) => !skipped.has(page.file))
  assert.equal(documents.size, ready.length)
  let redirects = 0
  for (const page of ready) {
    const document = documents.get(page.route)
    assert.equal(document?.title, page.title, page.file)
    assert.equal(document?.description, page.description, page.file)
    if (page.oldUrl.replace(/\/$/, "") !== page.route.replace(/\/$/, "")) {
      const legacy = await readFile(join(out, page.oldUrl, "index.html"), "utf8")
      assert.ok(legacy.includes('rel="canonical" href="' + page.route + '"'), page.oldUrl)
      redirects++
    }
  }
  receipt.build = {
    documents: site.documents,
    redirects,
    inventoryRevision: site.inventoryRevision,
  }
} catch (error) {
  const failure =
    /** @type {{ code?: string, name: string, message: string, location?: unknown }} */ (error)
  receipt.build = {
    error: failure.code ?? failure.name,
    message: failure.message,
    location: failure.location,
  }
  process.exitCode = 1
}
if (output) await writeFile(output, JSON.stringify(receipt, null, 2) + "\n")
console.log(
  JSON.stringify({
    root,
    framework: from,
    summary: receipt.summary,
    diagnostics: counts,
    build: receipt.build,
  }),
)
