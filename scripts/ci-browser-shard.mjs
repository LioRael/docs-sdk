import { readdirSync } from "node:fs"
import { relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

// Mean spec durations (seconds) from two full Verify runs: 49072371247 and 49073612499.
// Refresh the heavy weights from the chromium-times artifacts when the slowest shard
// drifts. Short and new specs still run with the default weight. Keep files intact.
const weights = new Map([
  ["workbench", 222],
  ["official-ui-reference", 100],
  ["site-renderers", 83],
  ["verify-examples-cli", 83],
  ["official-navigation", 79],
  ["astro", 55],
  ["theme", 33],
  ["site", 30],
  ["editor", 24],
  ["official-context", 21],
  ["registered-examples", 21],
  ["component-handbook", 17],
  ["next", 17],
  ["site-navigation-composition", 17],
  ["native-solid", 16],
  ["native-web-dev", 16],
  ["react-starter", 16],
  ["document-motion", 15],
  ["dev-hot-update", 14],
  ["document-state", 13],
  ["package-islands", 13],
  ["next-dev-refresh", 12],
  ["official-onboarding", 11],
  ["site-mount", 10],
  ["embedded-solid", 9],
])

// Keep the site-only split unchanged: the official-UI spec is already comparable
// to the remaining official specs combined.
const siteWeights = new Map([
  ["official-ui-reference", 80],
  ["official-navigation", 55],
  ["official-context", 15],
])

/**
 * @param {readonly string[]} files
 * @param {number} shardCount
 * @param {boolean} siteOnly
 */
export function distributeBrowserSpecs(files, shardCount, siteOnly = false) {
  const costs = siteOnly ? siteWeights : weights
  const weight = (path) =>
    costs.get(path.slice("tests/".length, -".spec.ts".length)) ?? (siteOnly ? 5 : 4)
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
  for (const path of distributeBrowserSpecs(files, count, siteOnly)[index - 1]) {
    // Playwright treats each CLI argument as a regex matched against the absolute filename.
    console.log("/" + path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$")
  }
}
