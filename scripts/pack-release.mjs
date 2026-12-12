import { execFileSync } from "node:child_process"
import { access, cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve, sep } from "node:path"
import { embedPackageDocs } from "@docs-sdk-dev/cli/dependency"
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"

/** @typedef {Record<string,string>} Dependencies */
/** @typedef {{ name: string, version: string, private?:boolean, dependencies?: Dependencies, optionalDependencies?: Dependencies, peerDependencies?: Dependencies, exports?: unknown, bin?: unknown, engines?: Dependencies }} Package */
/** @typedef {{ name:string, version:string, files:{path:string,size:number}[], filename:string, size:number, unpackedSize:number, integrity:string }} Archive */

const output = resolve(process.argv[2] ?? ".docs-sdk/release")
const workspace = await readdir("packages", { withFileTypes: true })
const candidates = await Promise.all(
  workspace
    .filter((entry) => entry.isDirectory())
    .map(async ({ name }) => {
      const path = join("packages", name, "package.json")
      try {
        const pkg = /** @type {Package} */ (JSON.parse(await readFile(path, "utf8")))
        return { ...pkg, folder: name }
      } catch (error) {
        if (error.code !== "ENOENT") throw error
      }
    }),
)
const packages = candidates
  .filter((pkg) => pkg !== undefined)
  .filter((pkg) => pkg.name && !pkg.private)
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
// Keep source manifests and checked-in manuals untouched. Only the npm-selected files
// enter staging, including the generated, framework-specific Markdown guides.
const setup = new Map([
  ["core", "sdk/content-model"],
  ["reader", "sdk/reader"],
  ["linker", "sdk/linker"],
  ["node", "sdk/publication"],
  ["web", "framework/application"],
  ["react", "framework/hosts"],
  ["solid", "framework/hosts"],
  ["next", "framework/hosts"],
  ["astro", "framework/hosts/astro"],
])
/** @param {string[]} args */
function pack(args) {
  const result = /** @type {Record<string, Archive>} */ (
    JSON.parse(
      execFileSync("npm", ["pack", "--json", "--ignore-scripts", ...args], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "inherit"],
        maxBuffer: 16 * 1024 * 1024,
      }),
    )
  )
  return Object.values(result)
}
const stage = await mkdtemp(join(tmpdir(), "docs-sdk-release-"))
/** @type {Map<string, string[]>} */
const publications = new Map()
/** @type {Map<string,Archive>} */
const packed = new Map()
try {
  const entries = pack(["--dry-run", ...packages.flatMap(({ name }) => ["--workspace", name])])
  const directories = []
  for (const { folder, name } of packages) {
    const source = resolve("packages", folder)
    const directory = join(stage, folder)
    const files = entries.find((pkg) => pkg.name === name)?.files
    if (!files) throw new Error("Missing pack list for " + name)
    await mkdir(directory)
    const paths = new Set([""])
    for (const { path } of files) {
      const segments = path.split("/")
      for (let depth = 1; depth <= segments.length; depth++)
        paths.add(segments.slice(0, depth).join(sep))
    }
    await cp(source, directory, {
      recursive: true,
      filter: (file) => paths.has(file.slice(source.length + 1)),
    })
    const start = setup.get(folder)
    const guides = start
      ? {
          setup: { en: "docs/" + start + ".md", "zh-CN": "docs/zh-CN/" + start + ".md" },
          guides: "docs/index.md",
        }
      : { setup: "README.md" }
    const { inventoryRevision } = await embedPackageDocs({ directory, guides })
    const publication = await discoverDocumentation(directory, name)
    if (publication.status !== "opened") throw new Error("Cannot open guides for " + name)
    for (const id of Object.keys(guides)) {
      for (const context of [{}, ...(await publication.exportContexts(id))]) {
        const result = await publication.readExport(id, context)
        if (result.status !== "exact" || result.kind !== "markdown")
          throw new Error("Unable to read " + name + " guide " + id + " " + JSON.stringify(context))
      }
    }
    const inventory = /** @type {import("@docs-sdk-dev/reader").ArtifactInventory} */ (
      JSON.parse(
        await readFile(join(directory, "docs", inventoryRevision, "artifacts.json"), "utf8"),
      )
    )
    publications.set(
      name,
      ["artifacts.json", ...Object.keys(inventory.files)].map(
        (file) => "docs/" + inventoryRevision + "/" + file,
      ),
    )
    directories.push(directory)
  }
  for (const pkg of pack(["--pack-destination", output, ...directories])) packed.set(pkg.name, pkg)
} finally {
  await rm(stage, { recursive: true, force: true })
}
const records = []
/** @param {unknown} entry @returns {string[]} */
function targets(entry) {
  if (typeof entry === "string") return [entry]
  return entry && typeof entry === "object" ? Object.values(entry).flatMap(targets) : []
}
for (const { name, version, exports: entries, bin, engines } of packages) {
  const pkg = packed.get(name)
  if (pkg?.version !== version) throw new Error(`Missing tarball for ${name}@${version}.`)
  const paths = new Set(pkg.files.map(({ path }) => path))
  for (const target of [...targets(entries), ...targets(bin), ...(publications.get(name) ?? [])]) {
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
