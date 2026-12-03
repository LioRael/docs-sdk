import { posix } from "node:path"
import { build, type PluginOption } from "vite"
import { DocsError, isProviderAssetPath } from "@docs-sdk-dev/core"
import type { BuildEntry, BuildProfile, BuildInput } from "@docs-sdk-dev/core/resources"
import { staticChunkClosure, type StaticChunk } from "./chunk-closure.js"

/** Bundle one profile at a time. Project sources come exclusively from the captured module map. */
export function viteBuildProfile(
  options: Omit<BuildProfile, "build"> & {
    plugins?: PluginOption[]
    preview?: (input: BuildInput) => { markdown: string; export?: string }
  },
): BuildProfile {
  const { plugins = [], preview, ...profile } = options
  return {
    ...profile,
    async build(group, inputs) {
      const modules = new Map<string, string>()
      const entries = new Map<string, string>()
      const input: Record<string, string> = {}
      const ordered = [...group].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      for (const [index, resource] of ordered.entries()) {
        const directory = "/@docs-resource/" + index + "/"
        if (!isProviderAssetPath(resource.file))
          throw new DocsError(
            "DOCS_BUILD_PROFILE_INPUT",
            "Expected a captured relative source path.",
            { source: resource.file },
          )
        for (const [path, text] of inputs) {
          if (!isProviderAssetPath(path))
            throw new DocsError(
              "DOCS_BUILD_PROFILE_INPUT",
              "Expected a captured relative input path.",
              { source: path },
            )
          modules.set(directory + path, text)
        }
        const id = directory + resource.file
        modules.set(id, resource.text)
        input["entry-" + index] = id
        entries.set(id, resource.key)
      }
      const result = await build({
        configFile: false,
        envFile: false,
        publicDir: false,
        logLevel: "silent",
        base: "./",
        plugins: [
          {
            name: "docs-resource-inputs",
            enforce: "pre",
            resolveId(source, importer) {
              if (modules.has(source)) return source
              if (!importer?.startsWith("/@docs-resource/")) return
              if (source.startsWith(".")) {
                const target = posix.join(posix.dirname(importer), source)
                const groupRoot = importer.split("/").slice(0, 3).join("/") + "/"
                if (target.startsWith(groupRoot) && modules.has(target)) return target
              }
              if (
                Object.keys(profile.runtime ?? {}).some(
                  (pkg) => source === pkg || source.startsWith(pkg + "/"),
                )
              )
                return { id: source, external: true }
              throw new DocsError(
                "DOCS_BUILD_PROFILE_INPUT",
                "Declare the module in the profile's inputs or runtime.",
                { source },
              )
            },
            load(id) {
              return modules.get(id)
            },
          },
          ...plugins,
        ],
        build: {
          write: false,
          emptyOutDir: false,
          modulePreload: false,
          cssCodeSplit: true,
          rolldownOptions: {
            input,
            preserveEntrySignatures: "strict",
            output: { format: "es", entryFileNames: "[name]-[hash].js" },
          },
        },
      })
      const files = []
      const compiled: Record<string, BuildEntry> = {}
      const chunks: Record<string, StaticChunk> = Object.create(null)
      const emittedEntries = new Map<string, string>()
      for (const bundle of Array.isArray(result) ? result : [result]) {
        if (!("output" in bundle)) throw new Error("Resource builds must return emitted files.")
        for (const item of bundle.output) {
          const bytes = item.type === "chunk" ? item.code : item.source
          files.push({
            path: item.fileName,
            bytes: typeof bytes === "string" ? new TextEncoder().encode(bytes) : bytes,
          })
          if (item.type !== "chunk") continue
          chunks[item.fileName] = {
            file: item.fileName,
            imports: item.imports,
            css: [...(item.viteMetadata?.importedCss ?? [])],
            assets: [...(item.viteMetadata?.importedAssets ?? [])],
          }
          const key = item.isEntry && item.facadeModuleId && entries.get(item.facadeModuleId)
          if (key) emittedEntries.set(key, item.fileName)
        }
      }
      for (const [key, entry] of emittedEntries) {
        const closure = staticChunkClosure([entry], chunks)
        compiled[key] = {
          entry,
          imports: closure.modules.filter((file) => file !== entry),
          css: closure.css,
          assets: closure.assets,
        }
      }
      if (preview)
        for (const [index, resource] of ordered.entries()) {
          const source = "sources/" + index + ".txt"
          files.push({ path: source, bytes: new TextEncoder().encode(resource.text) })
          compiled[resource.key]!.preview = { ...preview(resource), source }
        }
      return { files, entries: compiled }
    },
  }
}
