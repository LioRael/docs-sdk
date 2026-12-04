import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

const oxlint = new URL("../node_modules/oxlint/bin/oxlint", import.meta.url)
const baseline = new URL("./unsafe-types.json", import.meta.url)
const args = process.argv.slice(2)
const result = spawnSync(
  process.execPath,
  [
    fileURLToPath(oxlint),
    "--report-unused-disable-directives",
    ...(args.length ? args : ["--format", "json"]),
  ],
  { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
)
if (result.error) throw result.error

// Forward requested options to Oxlint for focused diagnostics and editor integrations.
if (args.length) {
  process.stdout.write(result.stdout)
  process.stderr.write(result.stderr)
  process.exit(result.status ?? 1)
}

if (result.stderr) process.stderr.write(result.stderr)
let report
try {
  report = JSON.parse(result.stdout)
} catch {
  process.stdout.write(result.stdout)
  process.exit(result.status || 1)
}

const debtRules = [
  "typescript(no-explicit-any)",
  "typescript(no-unsafe-assignment)",
  "typescript(no-unsafe-return)",
]
const limits = JSON.parse(readFileSync(baseline, "utf8"))
const debt = new Map()
function location(item) {
  const span = item.labels?.[0]?.span
  return `${item.filename}:${span?.line ?? 1}:${span?.column ?? 1}`
}
for (const item of report.diagnostics) {
  const rule = debtRules.indexOf(item.code)
  if (item.severity !== "warning" || rule === -1) {
    console.error(`${location(item)}: ${item.severity} ${item.code}: ${item.message}`)
    continue
  }
  const [root, workspace] = item.filename.split("/")
  const area =
    root === "packages" || root === "apps" || root === "examples"
      ? `${root}/${workspace}`
      : root.includes(".")
        ? "."
        : root
  if (!debt.has(area))
    debt.set(
      area,
      debtRules.map(() => []),
    )
  debt.get(area)[rule].push(item)
}

let exceeded = false
for (const [area, entries] of debt) {
  entries.forEach((items, index) => {
    const rule = debtRules[index]
    const limit = limits[rule]?.[area] ?? 0
    if (items.length <= limit) return
    exceeded = true
    console.error(`${area}: ${rule} increased from ${limit} to ${items.length}`)
    for (const item of items) console.error(`  ${location(item)}: ${item.message}`)
  })
}
const total = [...debt.values()].flat().reduce((sum, items) => sum + items.length, 0)
console.log(
  `Oxlint checked ${report.number_of_files} files. Existing unsafe-type diagnostics: ${total}.`,
)
process.exitCode = result.status || Number(exceeded)
