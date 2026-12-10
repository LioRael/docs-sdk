import { spawnSync } from "node:child_process"
import { readFileSync, readdirSync } from "node:fs"
import { fileURLToPath } from "node:url"

const [runtime, selection, extra] = process.argv.slice(2)
if (
  (runtime !== "bun" && runtime !== "node") ||
  extra ||
  (selection && selection !== "--list" && !/^[1-9]\d*\/[1-9]\d*$/.test(selection))
)
  throw Error("Usage: bun scripts/run-test-suite.mjs <bun|node> [<shard>/<total>|--list]")

// Only proven suites use Bun. Any newly added file still runs in the Node integration lane until promoted.
const candidates = readFileSync(new URL("./bun-test-files.txt", import.meta.url), "utf8")
  .trim()
  .split(/\r?\n/)
const files = readdirSync(new URL("../tests/", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".test.ts"))
  .map((entry) => "tests/" + entry.name)
const bun = new Set(candidates)
if (candidates.length !== bun.size || candidates.some((path) => !files.includes(path)))
  throw Error("Bun test inventory contains a duplicate or missing test file.")

const selected = files.filter((path) => bun.has(path) === (runtime === "bun")).sort()
if (!selected.length) throw Error("No test files selected.")
if (selection === "--list") {
  console.log(selected.join("\n"))
} else {
  const args =
    runtime === "bun"
      ? ["test", "--parallel=4", "--timeout=60000", ...(selection ? ["--shard=" + selection] : [])]
      : ["--import", "tsx", "--test", ...(selection ? ["--test-shard=" + selection] : [])]
  const result = spawnSync(runtime === "bun" ? process.execPath : "node", [...args, ...selected], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    stdio: "inherit",
  })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
