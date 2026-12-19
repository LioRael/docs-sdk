import { conventionExampleFile } from "./example-convention.js"
import { defineSource } from "./source.js"
import type { SourceContext, SourceInstance } from "./source.js"
import { DocsError, type ExampleVerification } from "./model.js"
import { isSourceAssetPath } from "./source-path.js"
import { dimensionDirectories } from "./dimension-directories.js"
import { filePattern } from "./resource-discovery.js"
import { matchesCondition } from "@docs-sdk-dev/reader"
import { readDimensionData } from "./dimension-data.js"
import { fromJsonSchema } from "./schema.js"
import { canonicalJson, contextKey, isEntityId, resolveContext } from "./semantic.js"
import {
  defineExample,
  source,
  type ExampleDefinition,
  type ExampleProjection,
} from "./source-reference.js"

type Framework = "solid" | "react" | "vue" | "svelte"
export interface ExampleCandidate {
  id: string
  module: string
  when?: Record<string, string>
  framework?: Framework
  export?: string
  projection?: ExampleProjection
  markdown?: string
  files?: readonly string[]
  verify?: ExampleVerification
}
const declaredAt = Symbol("example metadata source")
type LocatedCandidate = ExampleCandidate & { [declaredAt]?: string }
interface DiscoveryHost {
  root: string
  files: readonly string[]
  read(path: string): ReturnType<SourceContext["read"]>
  loadModule(path: string): Promise<unknown>
}
export type ExampleDiscovery = (
  host: DiscoveryHost,
) => readonly ExampleCandidate[] | Promise<readonly ExampleCandidate[]>
function invalid(message: string, path: string): never {
  throw new DocsError("DOCS_EXAMPLE_DISCOVERY", message, { source: path })
}
function relative(file: string, prefix = "") {
  if (typeof file !== "string") return invalid("Expected a relative example file.", prefix)
  const path = prefix + file.replace(/^\.\//, "")
  if (!isSourceAssetPath(path)) invalid("Expected a file inside the example directory.", path)
  return path
}
function candidates(raw: unknown, path: string): LocatedCandidate[] {
  const items = Array.isArray(raw) ? raw : [raw]
  for (const item of items)
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.id !== "string" ||
      !isEntityId("example:" + item.id) ||
      typeof item.module !== "string" ||
      (item.when !== undefined &&
        (!item.when ||
          typeof item.when !== "object" ||
          Array.isArray(item.when) ||
          Object.values(item.when).some((value) => typeof value !== "string"))) ||
      (item.files !== undefined &&
        (!Array.isArray(item.files) ||
          item.files.some((file: unknown) => typeof file !== "string"))) ||
      ["export", "markdown", "framework"].some(
        (key) => item[key] !== undefined && typeof item[key] !== "string",
      )
    )
      invalid("Expected an example ID, module and optional files and context.", path)
  return items as LocatedCandidate[]
}
export const discover = {
  files(options: {
    pattern: string
    exclude?: readonly string[]
    map(input: { file: string; captures: Record<string, string> }): ExampleCandidate | undefined
  }): ExampleDiscovery {
    const include = filePattern(options.pattern),
      exclude = options.exclude?.map(filePattern)
    return (host) =>
      host.files.flatMap((file) => {
        const match = include.exec(file)
        if (!match || exclude?.some((test) => test.test(file))) return []
        const candidate = options.map({ file, captures: { ...match.groups } })
        return candidate ? [candidate] : []
      })
  },
  /** Match framework filenames and optionally choose their path relative to the content owner. */
  convention(path: (file: string) => string | undefined = (file) => file): ExampleDiscovery {
    return ({ files }) =>
      files.flatMap((module) => {
        const location = path(module)
        const match = location && conventionExampleFile(location)
        if (!match) return []
        const { stem, framework: variant } = match
        const { directories, context } = dimensionDirectories(stem.split("/"), (message) =>
          invalid(message, module),
        )
        if (Object.hasOwn(context, "framework"))
          invalid("Specify the framework in the example filename.", module)
        return [
          {
            id: directories.join("/"),
            module,
            when: { ...context, framework: variant },
            framework: variant === "next" ? "react" : (variant as Framework),
          },
        ]
      })
  },
  modules({ pattern }: { pattern: string }): ExampleDiscovery {
    const match = filePattern(pattern)
    return async (host) => {
      const found: ExampleCandidate[] = []
      for (const file of host.files.filter((path) => match.test(path))) {
        let raw: unknown
        if (file.endsWith(".json")) {
          try {
            raw = JSON.parse((await host.read(file)).text)
          } catch (error) {
            invalid("Cannot read example metadata: " + String(error), file)
          }
        } else raw = await host.loadModule(file)
        const folder = file.slice(0, file.lastIndexOf("/") + 1)
        for (const item of candidates(raw, file)) {
          const candidate = {
            ...item,
            [declaredAt]: file,
            module: relative(item.module, folder),
            files: item.files?.map((path) => relative(path, folder)),
          }
          found.push(candidate)
        }
      }
      return found
    }
  },
}
const frameworks = ["solid", "react", "vue", "svelte"] as const
export function isConventionExample(file: string) {
  return conventionExampleFile(file) !== undefined
}

const convention = discover.convention()

const exampleData = fromJsonSchema<{ markdown: Record<string, string> }>({
  type: "object",
  additionalProperties: false,
  required: ["markdown"],
  properties: { markdown: { type: "object", additionalProperties: { type: "string" } } },
})

type ExampleDefaults = Pick<
  ExampleDefinition,
  "preload" | "setup" | "execution" | "files" | "preview"
>

/** Discover a directory of runnable variants from a single authorized source snapshot. */
export function examples(options: {
  root: string
  discover?: readonly ExampleDiscovery[]
  defaults?: ExampleDefaults
  messages?: string
  /** Explicit aliases, for example Next using a compatible React implementation. */
  frameworkAliases?: Readonly<Record<string, Framework>>
  /** Select variants on document Context keys independently of their runtime. */
  contexts?: Readonly<Record<string, Record<string, string>>>
  /** Defaults for the variants of one framework value, including an alias such as next. */
  frameworkDefaults?: Readonly<Record<string, ExampleDefaults>>
}): SourceInstance<ExampleCandidate> {
  const root = options.root.replace(/^\.\//, "").replace(/\/$/, "")
  const prefix = root === "." ? "" : relative(root) + "/"
  return defineSource({
    sourceId: "examples/" + (root === "." ? "root" : root),
    exampleSource: true as const,
    load: async (context: SourceContext) => {
      const files = context
        .glob(prefix + "**/*")
        .map((file) => file.slice(prefix.length))
        .sort()
      const host: DiscoveryHost = {
        root,
        files,
        read: (path) => context.read(relative(path, prefix)),
        loadModule: (path) => {
          if (!context.readMetadataModule)
            invalid("This host cannot load trusted metadata modules.", path)
          return context.readMetadataModule(relative(path, prefix))
        },
      }
      const variants = new Map<string, LocatedCandidate>()
      const records = []
      const discovered = (
        await Promise.all(
          (options.discover ?? [convention]).map(async (strategy) =>
            candidates(await strategy(host), root),
          ),
        )
      ).flat()
      const aliases = discovered.flatMap((candidate) =>
        Object.entries(options.frameworkAliases ?? {}).flatMap(([alias, framework]) => {
          if (candidate.when?.framework !== framework) return []
          const when = { ...candidate.when, framework: alias }
          if (
            discovered.some(
              (item) => item.id === candidate.id && contextKey(item.when) === contextKey(when),
            )
          )
            return []
          return [{ ...candidate, framework, when }]
        }),
      )
      const choices = new Map<LocatedCandidate, string>()
      const implementations = [...discovered, ...aliases].map((candidate): LocatedCandidate => {
        const choice = candidate.when?.framework
        const placement = choice && options.contexts?.[choice]
        if (!placement || !choice) return candidate
        const { framework: _choice, ...other } = candidate.when!
        const placed = { ...candidate, when: { ...other, ...placement } }
        choices.set(placed, choice)
        return placed
      })
      const messages = options.messages ?? prefix + "examples.data.json"
      const base = Object.fromEntries(
        implementations.map((item) => [item.id, item.markdown ?? item.id]),
      )
      const localized = await readDimensionData(context, messages, exampleData, { markdown: base })
      const applies = (variant: (typeof localized)[number], id: string) =>
        Object.hasOwn(variant.data.markdown, id) &&
        (!variant.paths ||
          variant.paths.some(
            ([field, key]) => field === "markdown" && (key === undefined || key === id),
          ))
      const byId = new Map<string, { context: Record<string, string>; item: LocatedCandidate }[]>()
      for (const item of implementations) {
        const editions = byId.get(item.id) ?? []
        editions.push({ context: item.when ?? {}, item })
        byId.set(item.id, editions)
      }
      for (const edition of localized)
        for (const id of Object.keys(edition.data.markdown))
          if (!byId.has(id))
            throw new DocsError("DOCS_DATA_INVALID", "No example matches " + id + ".", {
              source: edition.source,
            })
      const placements = implementations.map((item) => ({ item, when: item.when ?? {} }))
      if (localized.length) {
        for (const [id, editions] of byId) {
          const placed = new Set(editions.map(({ context }) => contextKey(context)))
          for (const edition of localized) {
            if (!applies(edition, id)) continue
            const { context } = edition
            for (const implementation of editions) {
              const when = { ...implementation.context, ...context }
              if (!matchesCondition(implementation.context, when)) continue
              const selector = contextKey(when)
              if (placed.has(selector)) continue
              const selection = resolveContext(editions, when)
              if (selection.status === "ambiguous")
                invalid("Conflicting implementations for " + id + "@" + selector + ".", messages)
              if (selection.status === "exact") {
                placements.push({ item: selection.value.item, when })
                placed.add(selector)
              }
            }
          }
        }
      }
      for (const { item, when } of placements) {
        const module = relative(item.module, prefix)
        const key = item.id + "@" + contextKey(when)
        const framework = item.framework ?? when.framework ?? "solid"
        if (!(frameworks as readonly string[]).includes(framework))
          invalid("Unsupported example framework " + framework, module)
        const copy = resolveContext(
          localized.filter((variant) => applies(variant, item.id)),
          when,
        )
        if (copy.status === "ambiguous")
          throw new DocsError(
            "DOCS_DATA_CONFLICT",
            "Multiple Markdown variants match " + item.id + ".",
            {
              source: messages,
            },
          )
        const markdown = copy.status === "exact" ? copy.value.data.markdown[item.id] : undefined
        const runtimeDefaults =
          options.frameworkDefaults?.[choices.get(item) ?? when.framework ?? ""] ??
          options.frameworkDefaults?.[framework]
        const defaults = { ...options.defaults, ...runtimeDefaults }
        if (options.defaults?.preview && runtimeDefaults?.preview)
          defaults.preview = { ...options.defaults.preview, ...runtimeDefaults.preview }
        const example = defineExample({
          ...defaults,
          id: item.id,
          source: source.module(module, { export: item.export ?? "default" }),
          context: when,
          projection: markdown === undefined ? item.projection : undefined,
          markdown:
            markdown ?? item.markdown ?? (item.projection === undefined ? item.id : undefined),
          verify: item.verify,
          execution: { ...defaults.execution, framework: framework as Framework },
        })
        const descriptor = {
          ...item,
          when,
          ...(markdown !== undefined && { markdown, projection: undefined }),
          ...(item.projection !== undefined &&
            markdown === undefined && {
              projection: example.fallbackBlocks
                ? { semantic: example.fallbackBlocks }
                : { markdown: example.markdown },
            }),
        }
        const prior = variants.get(key)
        if (prior && canonicalJson(prior) === canonicalJson(descriptor)) continue
        if (prior)
          invalid(
            "Conflicting " +
              key +
              " sources: " +
              [prior[declaredAt] ?? prior.module, item[declaredAt] ?? item.module]
                .sort()
                .join(", "),
            root,
          )
        variants.set(key, descriptor)
        const paths = [
          ...new Set([
            module,
            ...(defaults.files ?? []),
            ...(item.files?.map((file) => relative(file, prefix)) ?? []),
          ]),
        ]
        const metadata = item[declaredAt]
        const inputs = metadata ? [...new Set([...paths, relative(metadata, prefix)])] : paths
        const provenance = await Promise.all(
          inputs.map(async (path) => {
            const file = await context.read(path)
            return { source: path, revision: file.revision, git: file.git }
          }),
        )
        if (copy.status === "exact")
          provenance.push(
            ...copy.value.provenance.map((item) => ({
              ...item,
              git: undefined,
            })),
          )
        example.example.files = paths
        const { [declaredAt]: _location, ...metadataFields } = descriptor
        const data = { ...metadataFields, module, files: paths }
        records.push({
          id: item.id,
          title: item.id,
          dimensions: when,
          source: module,
          data,
          provenance,
          example,
          entities: [
            { id: "example:" + item.id, type: "example", context: when, data, provenance },
          ],
        })
      }
      return { records: records }
    },
  })
}
