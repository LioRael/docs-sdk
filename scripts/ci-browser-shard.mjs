import { readdirSync } from "node:fs"
import { relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

// Approximate relative costs for the longer specs. Unlisted and new files always
// run, with a small default weight. Keep files intact so their setup is not repeated.
const weights = new Map([
  ["official-ui-reference", 80],
  ["site-renderers", 60],
  ["official-navigation", 55],
  ["verify-examples-cli", 40],
  ["astro", 40],
  ["site", 20],
  ["theme", 20],
  ["editor", 20],
  ["workbench", 20],
  ["official-context", 15],
  ["next", 15],
])

/**
 * @param {readonly string[]} files
 * @param {number} shardCount
 */
export function distributeBrowserSpecs(files, shardCount) {
  const weight = (path) => weights.get(path.slice("tests/".length, -".spec.ts".length)) ?? 5
  const shards = Array.from({ length: shardCount }, () => ({ cost: 0, files: [] }))
  const ordered = [...files].sort((a, b) => weight(b) - weight(a) || (a < b ? -1 : a > b ? 1 : 0))
  for (const file of ordered) {
    const shard = shards.reduce((lightest, current) =>
      current.cost < lightest.cost ? current : lightest,
    )
    shard.files.push(file)
    shard.cost += weight(file)
  }
  return shards.map(({ files }) => files)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(process.argv[2] ?? "")
  if (!match) throw new Error("Expected a shard in index/count format")
  const index = Number(match[1])
  const count = Number(match[2])
  const siteOnly = process.env.SITE_ONLY === "true"
  const files = readdirSync("tests", { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".spec.ts"))
    .map((entry) =>
      relative(process.cwd(), resolve(entry.parentPath, entry.name)).replaceAll("\\", "/"),
    )
    .filter((path) => !siteOnly || /^tests\/official-.*\.spec\.ts$/.test(path))
  if (index > count || count > files.length) throw new Error("Invalid Chromium shard for the suite")
  for (const path of distributeBrowserSpecs(files, count)[index - 1]) {
    // Playwright treats each CLI argument as a regex matched against the absolute filename.
    console.log("/" + path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$")
  }
}
