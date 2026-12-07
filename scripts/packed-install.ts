import { execFileSync } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"

const installer = process.env.DOCS_PACK_INSTALLER ?? "npm"
if (installer !== "npm" && installer !== "pnpm" && installer !== "bun") {
  throw new Error("DOCS_PACK_INSTALLER must be npm, pnpm, or bun.")
}

/** Use the same verified release archive for each independent host. */
export function packedRelease(scratch: string, archived = process.env.DOCS_PACK_ARCHIVES) {
  const directory = resolve(archived ?? join(scratch, "archives"))
  if (!archived)
    execFileSync(process.execPath, ["scripts/pack-release.mjs", directory], { stdio: "inherit" })
  const records = JSON.parse(readFileSync(join(directory, "packages.json"), "utf8")) as {
    name: string
    version: string
    filename: string
    files: { path: string; size: number }[]
  }[]
  return records.map((record) => ({ ...record, file: join(directory, record.filename) }))
}

/** Install published tarballs in an external project. Consumers still build and run on Node. */
export function installPacked(
  project: string,
  archives: ReadonlyMap<string, string>,
  packages: readonly string[] = [],
) {
  const overrides = Object.fromEntries([...archives].map(([name, file]) => [name, "file:" + file]))
  if (installer === "pnpm") {
    const entries = Object.entries(overrides).map(
      ([name, archive]) =>
        `  ${JSON.stringify(name)}: ${JSON.stringify(archive)}
`,
    )
    writeFileSync(join(project, "pnpm-workspace.yaml"), "overrides:\n" + entries.join(""))
  } else if (installer === "bun") {
    const file = join(project, "package.json")
    const manifest = JSON.parse(readFileSync(file, "utf8")) as {
      overrides?: Record<string, string>
    }
    manifest.overrides = { ...manifest.overrides, ...overrides }
    writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n")
  }
  const args =
    installer === "npm"
      ? ["install", "--prefer-offline", "--no-audit", "--no-fund"]
      : installer === "pnpm"
        ? [packages.length ? "add" : "install", "--prefer-offline"]
        : [packages.length ? "add" : "install"]
  console.log(`Installing ${project} with ${installer} on Node ${process.versions.node}`)
  execFileSync(installer, [...args, ...packages], { cwd: project, stdio: "inherit" })
}
