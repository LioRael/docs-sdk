import { defineSource } from "./source.js"
import type { SourceContext, SourceInstance } from "./source.js"
import { DocsError, type ExampleVerification } from "./model.js"
import { isSourceAssetPath } from "./source-path.js"
import { dimensionDirectories } from "./dimension-directories.js"
import { filePattern } from "./resource-discovery.js"
import { canonicalJson, contextKey, isEntityId } from "./semantic.js"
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
  return items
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
const exampleFile = /^(.*)\.(solid|react|vue|svelte|next)\.(?:jsx?|tsx?|vue|svelte)$/
const visible = (file: string) => file.split("/").every((part) => !/^[._]/.test(part))

export function isConventionExample(file: string) {
  return visible(file) && exampleFile.test(file)
}

const convention: ExampleDiscovery = ({ files }) =>
  files.filter(isConventionExample).map((module) => {
    const [, name, variant] = exampleFile.exec(module)!
    const { directories, context } = dimensionDirectories(name!.split("/"), (message) =>
      invalid(message, module),
    )
    if (Object.hasOwn(context, "framework"))
      invalid("Specify the framework in the example filename.", module)
    return {
      id: directories.join("/"),
      module,
      when: { ...context, framework: variant! },
      framework: variant === "next" ? "react" : (variant as Framework),
    }
  })

type ExampleDefaults = Pick<ExampleDefinition, "preload" | "setup" | "execution" | "files">

/** Discover a directory of runnable variants from a single authorized source snapshot. */
export function examples(options: {
  root: string
  discover?: readonly ExampleDiscovery[]
  defaults?: ExampleDefaults
  /** Explicit aliases, for example Next using a compatible React implementation. */
  frameworkAliases?: Readonly<Record<string, Framework>>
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
      for (const item of [...discovered, ...aliases]) {
        const module = relative(item.module, prefix)
        const when = item.when ?? {}
        const key = item.id + "@" + contextKey(when)
        const framework = item.framework ?? when.framework ?? "solid"
        if (!(frameworks as readonly string[]).includes(framework))
          invalid("Unsupported example framework " + framework, module)
        const example = defineExample({
          ...options.defaults,
          id: item.id,
          source: source.module(module, { export: item.export ?? "default" }),
          context: when,
          projection: item.projection,
          markdown: item.markdown ?? (item.projection === undefined ? item.id : undefined),
          verify: item.verify,
          execution: { ...options.defaults?.execution, framework: framework as Framework },
        })
        const descriptor = {
          ...item,
          ...(item.projection !== undefined && {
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
            ...(options.defaults?.files ?? []),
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
