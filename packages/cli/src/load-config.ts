import { DocsError, type createCompiler, type Collection, type ReadSource, type EntityInput, type Template, type Document, type ProviderReceipt } from "@docs-sdk-dev/core"
import type { DocsConfig, DocsConfigFactory } from "./config.js"

type Compilation = ReturnType<typeof createCompiler>
type Options = Parameters<Compilation["collection"]>[2]
/** Opt into dev reuse when the collection depends only on project code, the listed source reads and this revision. */
export function registerCollection<Data>(collection: Collection<Data>, cache?: { revision: string; inputs: readonly string[] }) {
  return {
    ...collection, ...(cache && { cache }),
    async compile(compiler: Compilation, options: Options) {
      return compiler.collection(collection, await collection.load(), options)
    },
  }
}
export type ProjectDefinition = Omit<DocsConfig, "collections"> & {
  providerReceipts?: readonly ProviderReceipt[]
  providerAssets?: ReadonlyMap<string, Uint8Array>
  collections: (read: ReadSource, entities: readonly EntityInput[]) => Record<string, {
    id: string; cache?: { revision: string; inputs: readonly string[] }; templateConfig?: string; template: Pick<Template<never>, "id" | "source" | "revision"> & {
      sections: readonly Pick<Template<never>["sections"][number], "id" | "title" | "required">[]
    };
    compile: (compiler: Compilation, options: Options) => Promise<Document[]>;
  }>;
}

type ConfiguredProject = Omit<ProjectDefinition, "providerReceipts" | "providerAssets">
export type ProjectFactory = (inputs: { environment: Readonly<Record<string, string | null | undefined>> }) =>
  ConfiguredProject | Promise<ConfiguredProject>

export function discoverConfig(files: ReadonlyMap<string, unknown>) {
  const entry = files.has("docs.config.ts") ? "docs.config.ts"
    : files.has("content/project.ts") ? "content/project.ts" : undefined
  const extensions = entry === "content/project.ts" ? [] : [...files.keys()].filter(path =>
    /^content\/(collections\/[^/]+\.collection|providers\/[^/]+\.provider)\.ts$/.test(path))
  return { entry, extensions }
}

export async function loadConfig(exported: DocsConfig | DocsConfigFactory, entry: string | undefined, extensions: string[],
  importFile: (path: string) => Promise<{ default: any }>, environment: Parameters<DocsConfigFactory>[0]["environment"]): Promise<ProjectDefinition> {
  const config: DocsConfig = typeof exported === "function" ? await exported({ environment }) : exported
  if (!config || typeof config !== "object" || Array.isArray(config))
    throw new DocsError("DOCS_PROJECT_INVALID", "Export a configuration object as the default export.", { source: entry })
  const providers = [...config.providers ?? []]
  const collections: Collection<any>[] = []
  for (const path of extensions) {
    const value = (await importFile(path)).default
    const provider = path.startsWith("content/providers/")
    if (!value?.id || typeof value[provider ? "collect" : "load"] !== "function")
      throw new DocsError("DOCS_PROJECT_INVALID", "Expected a default export defining this extension.", { source: path })
    if (provider) providers.push(value)
    else collections.push(value)
  }
  return { ...config, providers, collections(read, entities) {
    const registry: ReturnType<ProjectDefinition["collections"]> = Object.create(null)
    const configured = typeof config.collections === "function" ? config.collections(read, entities) : config.collections
    for (const collection of [...collections, ...configured ?? []]) {
      if (Object.hasOwn(registry, collection.id))
        throw new DocsError("DOCS_PROJECT_INVALID", `Duplicate collection ${collection.id}.`, { source: entry })
      registry[collection.id] = registerCollection(collection)
    }
    return registry
  } }
}
