import { posix } from "node:path"
import { build, type PluginOption } from "vite"
import { DocsError, fromJsonSchema, isSourceAssetPath } from "@docs-sdk-dev/core"
import {
  resourceSource,
  type BuildEntry,
  type BuildProfile,
  type BuildInput,
  type ResourceSource,
} from "@docs-sdk-dev/core/resources"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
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
        if (!isSourceAssetPath(resource.file))
          throw new DocsError(
            "DOCS_BUILD_PROFILE_INPUT",
            "Expected a captured relative source path.",
            { source: resource.file },
          )
        for (const [path, text] of inputs) {
          if (!isSourceAssetPath(path))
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
      const chunks = Object.create(null) as Record<string, StaticChunk>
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

/** Publish a captured browser module as an Example with an authored Markdown fallback. */
export function resourcePreview({
  id,
  sources,
  markdown,
  messages,
  profile,
  export: entry,
}: {
  id: string
  sources: readonly ResourceSource[]
  markdown?: string
  messages?: string
  profile?: Pick<BuildProfile, "id" | "version" | "inputs" | "runtime">
  export?: string
}) {
  return defineExtension({
    id: "presets/resource-preview/" + id,
    version: "1",
    sources: [
      resourceSource({
        id,
        sources,
        targets: [],
        steps: [],
        ...(messages && {
          data: {
            path: messages,
            schema: fromJsonSchema<Record<string, { markdown: string }>>({
              type: "object",
              additionalProperties: {
                type: "object",
                additionalProperties: false,
                required: ["markdown"],
                properties: { markdown: { type: "string" } },
              },
            }),
          },
        }),
        buildProfiles: [
          viteBuildProfile({
            id: "browser",
            version: "1",
            ...profile,
            kind: "example",
            match: {},
            preview(input) {
              const fallback = input.metadata?.markdown ?? markdown
              if (typeof fallback !== "string" || !fallback.trim())
                throw new DocsError(
                  "DOCS_BUILD_PROFILE_INPUT",
                  "A resource preview requires a Markdown fallback.",
                  {
                    source: input.file,
                  },
                )
              return { markdown: fallback, export: entry }
            },
          }),
        ],
      }),
    ],
  })
}
