// Before compiling, make sure every workspace package is linked into node_modules. Pulling a change that adds a
// package otherwise fails later as dozens of "Cannot find module" type errors instead of naming the fix.
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

const root = new URL("..", import.meta.url).pathname
const { workspaces = [] } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
const missing = []
for (const pattern of workspaces) {
  const folder = pattern.replace(/\/\*$/, "")
  for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
    const manifest = join(root, folder, entry.name, "package.json")
    if (!entry.isDirectory() || !existsSync(manifest)) continue
    const { name } = JSON.parse(readFileSync(manifest, "utf8"))
    if (name && !existsSync(join(root, "node_modules", name, "package.json"))) missing.push(name)
  }
}
if (missing.length) {
  console.error(
    `Workspace packages are not installed: ${missing.join(", ")}.\nRun bun install --frozen-lockfile, then try again.`,
  )
  process.exit(1)
}
