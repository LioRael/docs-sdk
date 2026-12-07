import { execFileSync } from "node:child_process"
import { access, mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"

const output = resolve(process.argv[2] ?? ".docs-sdk/release")
const workspace = await readdir("packages", { withFileTypes: true })
const candidates = await Promise.all(
  workspace
    .filter((entry) => entry.isDirectory())
    .map(async ({ name }) => {
      const path = join("packages", name, "package.json")
      try {
        return JSON.parse(await readFile(path, "utf8"))
      } catch (error) {
        if (error.code !== "ENOENT") throw error
      }
    }),
)
const packages = candidates.filter((pkg) => pkg?.name && !pkg.private)
const versions = new Map(packages.map((pkg) => [pkg.name, pkg.version]))
if (!versions.size || new Set(versions.values()).size !== 1)
  throw new Error("Use a single version across the Docs SDK release group.")
for (const pkg of packages) {
  for (const dependencies of [pkg.dependencies, pkg.optionalDependencies, pkg.peerDependencies]) {
    for (const [name, specifier] of Object.entries(dependencies ?? {})) {
      if (versions.has(name) && specifier !== versions.get(name))
        throw new Error(
          `${pkg.name} declares ${name}@${specifier}. Expected ${versions.get(name)}.`,
        )
    }
  }
}

await mkdir(output, { recursive: true })
const result = JSON.parse(
  execFileSync(
    "npm",
    [
      "pack",
      "--json",
      "--ignore-scripts",
      "--pack-destination",
      output,
      ...packages.flatMap(({ name }) => ["--workspace", name]),
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 16 * 1024 * 1024 },
  ),
)
const packed = new Map(Object.values(result).map((pkg) => [pkg.name, pkg]))
const records = []
function targets(entry) {
  if (typeof entry === "string") return [entry]
  return Object.values(entry ?? {}).flatMap(targets)
}
for (const { name, version, exports: entries, bin, engines } of packages) {
  const pkg = packed.get(name)
  if (pkg?.version !== version) throw new Error(`Missing tarball for ${name}@${version}.`)
  const paths = new Set(pkg.files.map(({ path }) => path))
  for (const target of [...targets(entries), ...targets(bin)]) {
    const file = target.replace(/^\.\//, "")
    if (file.includes("*")) {
      const [prefix, suffix] = file.split("*")
      if ([...paths].some((path) => path.startsWith(prefix) && path.endsWith(suffix))) continue
    } else if (paths.has(file)) continue
    throw new Error(`${name} package is missing its entry ${target}.`)
  }
  await access(join(output, pkg.filename))
  records.push({
    name,
    version,
    filename: pkg.filename,
    bytes: pkg.size,
    unpackedBytes: pkg.unpackedSize,
    integrity: pkg.integrity,
    files: /** @type {{ path: string, size: number }[]} */ (pkg.files),
    engines,
  })
}
records.sort((a, b) => a.name.localeCompare(b.name))
await writeFile(join(output, "packages.json"), JSON.stringify(records, null, 2) + "\n")
console.log(`Packed ${records.length} packages at ${records[0].version} in ${output}.`)
