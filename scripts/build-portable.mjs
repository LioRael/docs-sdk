import { spawnSync } from "node:child_process"
import { readdirSync } from "node:fs"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

// Reader remains on tsdown: its package feeds both the browser size budget and
// the self-contained hybrid deployment selector.
const packages = ["blood", "linker", "openapi"]

for (const name of packages) {
  const cwd = fileURLToPath(new URL(`../packages/${name}/`, import.meta.url))
  const source = join(cwd, "src")
  const input = readdirSync(source, { recursive: true, withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && entry.name.endsWith(".ts") && !entry.name.endsWith(".d.ts"),
    )
    .map((entry) => relative(cwd, join(entry.parentPath, entry.name)))
    .sort()
  if (!input.length) throw Error(`No TypeScript sources for ${name}.`)
  // Emit a module per source file. Keeping imports external preserves shared module identity
  // and consumer dependencies without the sourcemap loss in Bun 1.5's --no-bundle mode.
  const result = spawnSync(
    process.execPath,
    [
      "build",
      ...input,
      "--root",
      "src",
      "--outdir",
      "dist",
      "--target=node",
      "--packages=external",
      "--external",
      "./*",
      "--external",
      "../*",
      "--tree-shaking=false",
      "--sourcemap=linked",
    ],
    { cwd, encoding: "utf8" },
  )
  if (result.error) throw result.error
  if (result.stderr) process.stderr.write(result.stderr)
  if (result.status !== 0) {
    if (result.stdout) process.stdout.write(result.stdout)
    process.exit(result.status ?? 1)
  }
  console.log(`Built @docs-sdk-dev/${name}: ${input.length} modules with Bun.`)
}
