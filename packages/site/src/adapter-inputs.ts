import { type ModuleSource, digest } from "./adapter-cache.js"
import type { Plugin } from "vite"
import { join, basename, resolve, dirname, extname, isAbsolute } from "node:path"
import { mkdir, realpath, writeFile, readFile } from "node:fs/promises"
import {
  virtualExamples,
  virtualExamplePreviews,
  virtualTheme,
  virtualComponents,
  virtualNativePages,
  virtualNativeLoaders,
} from "./adapter-virtual-modules.js"

function webInputKind(path: string, suffix: string, assetsInclude: (path: string) => boolean) {
  if (suffix === "?raw") return "raw"
  if (suffix === "?url" || (assetsInclude(path) && ["", "?inline", "?no-inline"].includes(suffix)))
    return "asset"
  if (!suffix && /\.(?:[cm]?[jt]sx?|json|vue|svelte)$/.test(path)) return "module"
}

export function capturedModules(
  source: ModuleSource | undefined,
  revisions: Map<string, string>,
  probes: Map<string, string | null>,
  stage: string,
  staged: Map<string, string>,
  projectPath: (id: string) => string,
): Plugin {
  const copies = new Map<string, Promise<string>>()
  function existsInSnapshot(path: string) {
    const file = source?.(path, "cache")
    // A file that was absent can later outrank the module this bundle used.
    probes.set(path, file?.revision ?? null)
    return !!file
  }
  async function stageAsset(path: string, bytes: () => Uint8Array) {
    const folder = join(stage, "url-inputs", digest(path))
    await mkdir(folder, { recursive: true })
    const copy = join(await realpath(folder), basename(path))
    await writeFile(copy, bytes())
    staged.set(copy, path)
    return copy
  }
  return {
    name: "docs-sdk-captured-modules",
    enforce: "pre",
    async resolveId(specifier, importer) {
      if (!source || !importer) return
      const entry =
        importer === "\0" + virtualExamples ||
        importer === "\0" + virtualExamplePreviews ||
        importer === "\0" + virtualTheme ||
        importer === "\0virtual:docs-react-theme" ||
        importer === "\0virtual:docs-react-native-pages" ||
        importer === "\0virtual:docs-react-native-loaders" ||
        importer === "\0" + virtualComponents ||
        importer === "\0" + virtualNativePages ||
        importer === "\0" + virtualNativeLoaders
      if (!entry && !revisions.has(importer)) return
      const config = this.environment.getTopLevelConfig()
      const name = specifier.split("?")[0]!
      const suffix = specifier.slice(name.length)
      if (!name || specifier.includes("#")) return
      let path
      if (name.startsWith("/") && !name.startsWith("//")) path = resolve(config.root, "." + name)
      else if (!entry && (name.startsWith("./") || name.startsWith("../")))
        path = resolve(dirname(importer), name)
      else return
      if (webInputKind(path, suffix, config.assetsInclude) && existsInSnapshot(path))
        return path + suffix
      if (entry || suffix) return
      const extension = extname(name)
      if (extension) {
        if (!/^\.(?:js|jsx|mjs|cjs)$/.test(extension)) return
        const tsPath = path.slice(0, -extension.length) + extension.replace("js", "ts")
        if (existsInSnapshot(tsPath)) return tsPath
        if (extension === ".js" && existsInSnapshot(tsPath + "x")) return tsPath + "x"
        return
      }
      if (existsInSnapshot(path)) return
      const extensions = this.environment.config.resolve.extensions
      const leaf = name.split("/").at(-1)
      if (leaf && leaf !== "." && leaf !== "..") {
        for (const extension of extensions) {
          if (existsInSnapshot(path + extension)) return path + extension
        }
      }
      // A directory package owns its entry point and conditions.
      if (existsInSnapshot(join(path, "package.json"))) return
      for (const extension of extensions) {
        const index = join(path, "index" + extension)
        if (existsInSnapshot(index)) return index
      }
      // Preserve the host's diagnostic for an existing file omitted from its declared snapshot.
      const originalImporter = projectPath(importer)
      if (originalImporter !== importer) {
        const live = await this.resolve(specifier, originalImporter, { skipSelf: true })
        if (live && isAbsolute(live.id)) source(live.id, "load")
      }
    },
    async load(id) {
      if (!source || !isAbsolute(id)) return
      const query = id.indexOf("?")
      const suffix = query >= 0 ? id.slice(query) : ""
      const path = query >= 0 ? id.slice(0, query) : id
      if (staged.has(path)) return
      const kind = webInputKind(path, suffix, this.environment.getTopLevelConfig().assetsInclude)
      if (!kind) return
      const file = source(path, "load")
      if (file) {
        if (kind === "asset") {
          if (!file.bytes) return
          // Different URL modes can load concurrently. Give Vite one completed immutable file for all of them.
          let copy = copies.get(path)
          if (!copy) copies.set(path, (copy = stageAsset(path, file.bytes)))
          revisions.set(id, file.revision)
          return {
            code: `export { default } from ${JSON.stringify((await copy) + suffix)}`,
            moduleType: "js",
          }
        }
        revisions.set(id, file.revision)
        return kind === "raw"
          ? { code: `export default ${JSON.stringify(file.text)}`, moduleType: "js" }
          : file.text
      }
    },
  }
}

export const adapterInputsRevision = digest(await readFile(new URL(import.meta.url)))
