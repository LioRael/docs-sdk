import { existsSync, globSync, readFileSync, readdirSync } from "node:fs"
import { join, relative, resolve, sep } from "node:path"
import ts from "typescript"

/**
 * @typedef {{
 *   name: string,
 *   dependencies?: Record<string, string>,
 *   optionalDependencies?: Record<string, string>,
 *   peerDependencies?: Record<string, string>,
 *   exports?: Record<string, ExportTarget>,
 *   bin?: Record<string, ExportTarget>,
 * }} PackageManifest
 * @typedef {string | null | { [condition: string]: ExportTarget }} ExportTarget
 */

/** @type {Map<string, { root: string, manifest: PackageManifest }>} */
const packages = new Map()
for (const folder of readdirSync("packages", { withFileTypes: true })) {
  if (!folder.isDirectory()) continue
  const root = join("packages", folder.name)
  const manifest = /** @type {PackageManifest} */ (
    JSON.parse(readFileSync(join(root, "package.json"), "utf8"))
  )
  packages.set(manifest.name, { root, manifest })
}

/** @type {Set<string>} */
const errors = new Set()
/** @type {Map<string, string[]>} */
const graph = new Map()
const framework =
  /^(?:@solidjs\/|solid-js(?:\/|$)|@ui-sdk\/(?:solid|react|vue|svelte)(?:\/|$)|react(?:-dom)?(?:\/|$)|next(?:\/|$)|vue(?:\/|$)|svelte(?:\/|$)|vite(?:\/|$))/
const reader = "@docs-sdk-dev/reader"
const core = "@docs-sdk-dev/core"
const web = "@docs-sdk-dev/web"
/**
 * @param {string} specifier
 * @param {string} name
 */
const belongsTo = (specifier, name) => specifier === name || specifier.startsWith(name + "/")
/**
 * @param {string} specifier
 * @param {string[]} allowed
 */
const otherSdkPackage = (specifier, allowed) =>
  specifier.startsWith("@docs-sdk-dev/") && !allowed.some((name) => belongsTo(specifier, name))
/** @type {Map<string, (name: string) => boolean>} */
const forbidden = new Map([
  [reader, (name) => otherSdkPackage(name, [reader])],
  [
    core,
    (name) =>
      framework.test(name) ||
      name.startsWith("node:") ||
      name.startsWith("@ui-sdk/") ||
      otherSdkPackage(name, [core, reader]) ||
      name === reader + "/node",
  ],
  [
    web,
    (name) =>
      framework.test(name) ||
      name.startsWith("node:") ||
      otherSdkPackage(name, [web, core, reader]),
  ],
  [
    "@docs-sdk-dev/solid",
    (name) => belongsTo(name, "@docs-sdk-dev/react") || /^react(?:-dom)?(?:\/|$)/.test(name),
  ],
  [
    "@docs-sdk-dev/react",
    (name) => belongsTo(name, "@docs-sdk-dev/solid") || /^(?:solid-js|@solidjs\/)/.test(name),
  ],
  ["@docs-sdk-dev/next", (name) => belongsTo(name, "@docs-sdk-dev/site")],
])

/**
 * @param {string} name
 * @param {string} root
 * @param {ExportTarget | undefined} target
 */
function checkExport(name, root, target) {
  if (!target) return
  if (typeof target === "object") {
    for (const value of Object.values(target)) checkExport(name, root, value)
    return
  }
  const valid = target.includes("*")
    ? globSync(target.slice(2), { cwd: root }).length > 0
    : existsSync(resolve(root, target))
  if (!target.startsWith("./") || !valid)
    errors.add(name + " has an unresolved export target " + target)
}

for (const [name, { root, manifest }] of packages) {
  const declared = {
    ...manifest.dependencies,
    ...manifest.optionalDependencies,
    ...manifest.peerDependencies,
  }
  graph.set(
    name,
    Object.keys(declared)
      .filter((edge) => packages.has(edge))
      .sort(),
  )
  const rejects = forbidden.get(name)
  for (const dependency of Object.keys(declared))
    if (rejects?.(dependency)) errors.add(name + " declares a forbidden dependency " + dependency)
  for (const target of Object.values(manifest.exports ?? {})) checkExport(name, root, target)
  for (const target of Object.values(manifest.bin ?? {})) checkExport(name, root, target)
  for (const directory of name === "@docs-sdk-dev/site" ? ["src", "assets"] : ["src"]) {
    const source = join(root, directory)
    if (!existsSync(source)) continue
    for (const entry of readdirSync(source, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.[cm]?[jt]sx?$/.test(entry.name)) continue
      const file = join(entry.parentPath, entry.name)
      const { importedFiles } = ts.preProcessFile(readFileSync(file, "utf8"), true, true)
      for (const { fileName: specifier } of importedFiles) {
        if (rejects?.(specifier))
          errors.add(file + " imports " + specifier + " across a package boundary")
        if (specifier.startsWith(".")) {
          const local = relative(root, resolve(entry.parentPath, specifier))
          if (local.startsWith(".." + sep)) {
            errors.add(file + " imports " + specifier + " outside its package")
          }
          continue
        }
        const owner = specifier.startsWith("@")
          ? specifier.split("/").slice(0, 2).join("/")
          : specifier.split("/")[0]
        const dependency = packages.get(owner)
        if (!dependency) continue
        const key = specifier === owner ? "." : "." + specifier.slice(owner.length)
        if (owner !== name && !Object.hasOwn(declared, owner))
          errors.add(file + " imports undeclared workspace package " + owner)
        if (
          !Object.hasOwn(dependency.manifest.exports ?? {}, key) &&
          !Object.keys(dependency.manifest.exports ?? {}).some(
            (pattern) => pattern.endsWith("/*") && key.startsWith(pattern.slice(0, -1)),
          )
        )
          errors.add(file + " imports an unexported subpath " + specifier)
      }
    }
  }
}

/** @type {Set<string>} */
const checked = new Set()
/**
 * @param {string} name
 * @param {string[]} [chain]
 */
function visit(name, chain = []) {
  if (chain.includes(name)) {
    errors.add("Package dependency cycle: " + [...chain, name].join(" -> "))
    return
  }
  if (checked.has(name)) return
  for (const dependency of graph.get(name)) visit(dependency, [...chain, name])
  checked.add(name)
}
for (const name of graph.keys()) visit(name)

if (errors.size) {
  for (const error of errors) console.error(error)
  process.exitCode = 1
} else if (process.argv.includes("--graph")) {
  console.log(JSON.stringify(Object.fromEntries(graph), null, 2))
} else {
  console.log("Verified workspace boundaries and export targets in " + packages.size + " packages.")
}
