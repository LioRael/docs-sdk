import { createHash } from "node:crypto"
import { readFile, readdir, rm, stat } from "node:fs/promises"
import { dirname, isAbsolute, join } from "node:path"
import type { Plugin } from "vite"

export const digest = (bytes: string | Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex")
export const adapterCacheRevision = digest(await readFile(new URL(import.meta.url)))

/** Record every source module a build bundled, so a cached build can prove its inputs are unchanged. */
export type ModuleSource = (
  file: string,
  phase: "load" | "cache",
) => { readonly text: string; revision: string; bytes?: () => Uint8Array } | undefined

/** Vite reports CSS imports and asset dependencies to the bundler while transforming each stylesheet.
 * Rolldown does not expose the build's watch list on the output hook context. Record those same
 * files as they are registered, preserving the original transform, filter and watcher behavior.
 */
export function cssDependencies(files: Set<string>): Plugin {
  return {
    name: "docs-sdk-css-dependencies",
    configResolved(config) {
      const css = config.plugins.find((plugin) => plugin.name === "vite:css")
      const transform = css?.transform
      if (!css || !transform || typeof transform === "function")
        throw new Error("Unsupported Vite CSS transform hook.")
      const handler = transform.handler
      css.transform = {
        ...transform,
        handler(code, id, options) {
          const context = Object.create(this) as typeof this
          context.addWatchFile = (file) => {
            files.add(file)
            this.addWatchFile(file)
          }
          return handler.call(context, code, id, options)
        },
      }
    },
  }
}

export function modulesPlugin(
  modules: Set<string>,
  captured: Map<string, string>,
  staged: Map<string, string>,
): Plugin {
  return {
    name: "docs-sdk-modules",
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue
        for (const id of output.moduleIds) {
          const file = id.split("?")[0]!
          // Linked workspaces and locally patched installed packages may change without a lockfile edit.
          if (isAbsolute(file) && !captured.has(id) && !staged.has(file)) modules.add(file)
        }
      }
    },
  }
}

/** An installed module's public export target can change while the previous file still exists. */
export async function includePackageManifests(modules: Set<string>) {
  const visited = new Set<string>()
  for (const file of [...modules]) {
    let directory = dirname(file)
    while (!visited.has(directory)) {
      visited.add(directory)
      const manifest = join(directory, "package.json")
      if (
        await stat(manifest).then(
          (info) => info.isFile(),
          (error: NodeJS.ErrnoException) => {
            if (error.code !== "ENOENT") throw error
            return false
          },
        )
      ) {
        modules.add(manifest)
        break
      }
      if (directory === dirname(directory)) break
      directory = dirname(directory)
    }
  }
}

async function unchanged(modules: Record<string, string>) {
  // Check a bounded batch at a time so stale entries still short-circuit.
  const entries = Object.entries(modules)
  const batchSize = 16
  for (let index = 0; index < entries.length; index += batchSize) {
    const matches = await Promise.all(
      entries.slice(index, index + batchSize).map(([file, expected]) =>
        readFile(file).then(
          (bytes) => digest(bytes) === expected,
          () => false,
        ),
      ),
    )
    if (matches.includes(false)) return false
  }
  return true
}

/** Keep the newest few entries in a directory; older ones belong to sources or toolchains no longer in use. */
export async function prune(directory: string, keep: number) {
  const entries = await Promise.all(
    (await readdir(directory).catch(() => [] as string[]))
      .filter((name) => /^[0-9a-f]{64}$/.test(name))
      .map(async (name) => ({ name, time: (await stat(join(directory, name))).mtimeMs })),
  )
  for (const { name } of entries.sort((left, right) => right.time - left.time).slice(keep))
    await rm(join(directory, name), { recursive: true, force: true })
}

/** Entries under one key differ only by source contents; return the first whose recorded modules all still match. */
export async function lookup(directory: string, source?: ModuleSource) {
  for (const name of await readdir(directory).catch(() => [] as string[])) {
    if (!/^[0-9a-f]{64}$/.test(name)) continue
    const meta = await readFile(join(directory, name, "meta.json"), "utf8").then(
      (text) =>
        JSON.parse(text) as {
          modules: Record<string, string>
          captured: Record<string, string | null>
        },
      () => null,
    )
    if (
      meta &&
      Object.entries(meta.captured).every(
        ([id, revision]) => (source?.(id.split("?")[0]!, "cache")?.revision ?? null) === revision,
      ) &&
      (await unchanged(meta.modules))
    )
      return { directory: join(directory, name), captured: meta.captured }
  }
  return null
}
