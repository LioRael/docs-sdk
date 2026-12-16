import { mkdir, readdir, readFile, readlink, realpath, symlink, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { createHash } from "node:crypto"
import { findInstalledPackage } from "@docs-sdk-dev/reader/node"
import { DocsError } from "@docs-sdk-dev/core"

export const themePackageName = (specifier: string) =>
  specifier
    .split("/")
    .slice(0, specifier.startsWith("@") ? 2 : 1)
    .join("/")
export const themePackagePrefix = "@theme-package/"

/** Only Web projections request package bytes. Ignore nested installs and workspace build caches. */
export async function captureThemePackage(root: string, name: string) {
  const location = await findInstalledPackage(root, name)
  if (!location) return undefined
  const directory = location.directory
  // A linked package can host its own Docs Site. Its active publication and history are build outputs.
  const active = await readlink(join(directory, "dist/site")).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT" && error.code !== "EINVAL" && error.code !== "ENOTDIR")
        throw error
      return ""
    },
  )
  const publishesHere =
    directory === (await realpath(root)) || /^revisions\/[a-f0-9]{64}$/.test(active)
  const files = new Map<string, { revision: string; bytes: Buffer }>()
  const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex")
  async function walk(folder: string) {
    const entries = await readdir(join(directory, folder), { withFileTypes: true })
    for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (["node_modules", ".git", ".docs-sdk"].includes(entry.name)) continue
      const path = folder ? folder + "/" + entry.name : entry.name
      if (publishesHere && (path === "dist/site" || path === "dist/revisions")) continue
      if (entry.isDirectory()) await walk(path)
      else if (entry.isFile()) {
        const bytes = await readFile(join(directory, path))
        files.set(path, { bytes, revision: hash(bytes) })
      } else
        throw new DocsError(
          "DOCS_SITE_INVALID",
          `Unsupported theme package file type in ${name}/${path}.`,
        )
    }
  }
  await walk("")
  const metadata = JSON.parse(files.get("package.json")!.bytes.toString("utf8")) as {
    dependencies?: Record<string, string>
    peerDependencies?: Record<string, string>
    optionalDependencies?: Record<string, string>
  }
  const dependencies: { dependency: string; directory: string }[] = []
  for (const dependency of new Set([
    ...Object.keys(metadata.dependencies ?? {}),
    ...Object.keys(metadata.peerDependencies ?? {}),
    ...Object.keys(metadata.optionalDependencies ?? {}),
  ])) {
    const installed = await findInstalledPackage(directory, dependency)
    if (installed) dependencies.push({ dependency, directory: installed.directory })
  }
  const revision = hash(JSON.stringify([...files].map(([path, file]) => [path, file.revision])))
  return {
    name,
    files,
    revision,
    dependencies,
    async stage(root: string) {
      const destination = join(root, "node_modules", name)
      for (const [path, file] of files) {
        await mkdir(dirname(join(destination, path)), { recursive: true })
        await writeFile(join(destination, path), file.bytes)
      }
      // Respect the theme's physical dependency versions in nested installs and workspace links.
      for (const { dependency, directory } of dependencies) {
        const target = join(destination, "node_modules", dependency)
        await mkdir(dirname(target), { recursive: true })
        await symlink(directory, target, "dir")
      }
    },
  }
}
