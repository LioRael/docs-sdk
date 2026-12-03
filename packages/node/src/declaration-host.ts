import { readFileSync, realpathSync, statSync } from "node:fs"
import { dirname, isAbsolute, join, posix, relative, sep } from "node:path"
import { isSoftwarePackageName } from "@docs-sdk-dev/reader/node"
import { digest } from "./project.js"

/** Resolve compiler probes against installed declarations and package metadata, including workspace links.
 * Keep the compiler's project-relative virtual path as the source identity in published provenance. */
export function declarationHost(root: string) {
  const roots = new Map<string, string | undefined>()
  function installed(importer: string, name: string) {
    const key = importer + ":" + name
    if (roots.has(key)) return roots.get(key)
    let current = join(root, importer)
    let found
    for (;;) {
      const candidate = join(current, "node_modules", name)
      if (statSync(candidate, { throwIfNoEntry: false })?.isDirectory()) {
        found = realpathSync(candidate)
        break
      }
      const parent = dirname(current)
      if (parent === current) break
      current = parent
    }
    roots.set(key, found)
    return found
  }
  return (virtual: string) => {
    if (
      virtual !== posix.normalize(virtual) ||
      !virtual.startsWith("/") ||
      virtual.includes("\\") ||
      !(virtual.endsWith("/package.json") || /\.d\.[cm]?ts$/.test(virtual))
    )
      return
    const parts = virtual.slice(1).split("/")
    const modules = parts.lastIndexOf("node_modules")
    if (modules < 0) return
    const start = modules + 1
    const count = parts[start]?.startsWith("@") ? 2 : 1
    const name = parts.slice(start, start + count).join("/")
    if (!isSoftwarePackageName(name) || parts.length <= start + count) return
    const directory = installed(parts.slice(0, modules).join("/"), name)
    if (!directory) return
    const file = join(directory, ...parts.slice(start + count))
    if (!statSync(file, { throwIfNoEntry: false })?.isFile()) return
    const actual = realpathSync(file)
    const local = relative(directory, actual)
    if (isAbsolute(local) || local === ".." || local.startsWith(".." + sep)) return
    const bytes = readFileSync(actual)
    return { text: bytes.toString("utf8"), revision: digest(bytes) }
  }
}
