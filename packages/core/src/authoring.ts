export {
  defineConnection,
  type Connection,
  type ComposedView,
  type PageView,
  type SourceView,
  type ViewModule,
  type ProjectView,
  type ProjectViewDefinition,
  type SourceViewDefinition,
  type ComposedViewDefinition,
} from "./project-resources.js"
export { defineDerivedSection } from "./generation.js"
export { defineMetadata, type MetadataDefinition } from "./metadata-authoring.js"
export type { MetadataInput } from "./metadata.js"
export { defineOgTemplate, defineOgRenderer } from "./og.js"
import type { DocumentModule } from "@docs-sdk-dev/reader"
import { DocsError, type Collection, type Entry, type ReadSource, type Template } from "./model.js"
import type { PageInput, TemplateDefinition } from "./template.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import { readPage } from "./pages.js"
import { accessRules, type AccessRule } from "./access.js"
import { contentAccessSegments, markdownAccessSegments } from "./access-content.js"
export { defineContext, defineContextKey } from "./context.js"
export {
  doc,
  entity,
  packageDoc,
  include,
  reference,
  type DocumentExport,
} from "@docs-sdk-dev/reader"
export { defineView } from "@docs-sdk-dev/reader/collection"
export {
  defineDocument,
  defineTemplate,
  extendTemplate,
  markdown,
  type TemplateDefinition,
} from "./template.js"
export type { Collection, Entry, Template }
export type { ExampleVerification } from "./model.js"

/** Carry the restrictions of every part when a producer consumes the whole source document. */
export function sourceDocumentAccess(page: PageInput) {
  const rules = [
    ...accessRules(page.access, page.file),
    ...accessRules(page.editionAccess, page.file),
    ...(page.inheritedAccess ?? []),
    ...Object.values(page.sectionAccess ?? {}).flatMap((rule) => accessRules(rule, page.file)),
  ]
  if (page.text !== undefined)
    for (const part of markdownAccessSegments(page.text, page.file) ?? [])
      rules.push(...part.access)
  if (page.content)
    for (const part of contentAccessSegments(page.content, page.file) ?? [])
      rules.push(...part.access)
  for (const part of page.parts ?? []) {
    const source = "file" in part ? part.file : (part.source ?? page.file)
    rules.push(...accessRules(part.access, source))
    if ("markdown" in part)
      for (const segment of markdownAccessSegments(part.markdown, source) ?? [])
        rules.push(...segment.access)
    if ("blocks" in part)
      for (const segment of contentAccessSegments(part, source) ?? []) rules.push(...segment.access)
  }
  return rules
}

export { enrichSource } from "./enrich-source.js"

export interface SecretReference {
  readonly environment: string
}

/** Describe a producer input without reading the host environment during discovery. */
export function env(environment: string): SecretReference {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(environment))
    throw new DocsError("DOCS_SOURCE_SECRET", "Expected an environment variable name.")
  return { environment }
}

export interface SourceContext {
  readSecret?(reference: SecretReference): string
  readonly signal?: AbortSignal
  /** Read verified output of a provider registered in this same project capture. */
  readProvider?(id: string): readonly import("./semantic.js").EntityInput[]
  resolveSource?<T>(source: SourceInstance<T>): Promise<readonly SourceRecord<T>[]>
  scope: string
  readMetadataModule?(path: string): Promise<unknown>
  /** Optional exact-match terms for adapters that explicitly support selection pushdown. */
  selection?: import("@docs-sdk-dev/reader/collection").FieldSelection
  read: ReadSource
  /** Optional synchronous host for TypeScript declaration and package metadata probes. */
  readDeclaration?(virtualPath: string): { text: string; revision: string } | undefined
  files: readonly string[]
  glob(pattern: string, options?: { exclude?: readonly string[] }): readonly string[]
  stat(path: string): Promise<{ revision: string } | undefined>
}

export type SourceRecord<Data> = Entry<Data> & {
  document?: PageInput
  example?: import("./source-reference.js").DefinedExample
  assets?: readonly import("./providers.js").ProviderAsset[]
}
/** The adapter promises deterministic records using only its options and tracked SourceContext inputs. */
export interface SourceCachePolicy {
  version: string
  inputs: "context"
  permissions?: string
}
export type SourceInstance<Data> = ((
  context: SourceContext,
) => readonly SourceRecord<Data>[] | Promise<readonly SourceRecord<Data>[]>) & {
  readonly sourceId?: string
  readonly documentScope?: string
  readonly acceptsSelection?: boolean
  readonly cache?: SourceCachePolicy & { options?: unknown }
}

export interface SourceCollection<Data> {
  access?: AccessRule
  id: string
  scope?: string
  source?: string
  templateConfig?: string
  /** Structured changes allowed on the registered configuration. An empty list makes it inspect-only. */
  templateOperations?: readonly "section.move"[]
  template?: Template<Data>
  from: SourceInstance<Data> | readonly SourceInstance<Data>[]
  where?: (Data extends object ? Partial<Data> : never) | ((data: Data) => boolean)
  sortBy?: keyof Data & string
}

export interface SourceAdapterContext extends SourceContext {
  readSecret(reference: SecretReference): string
  external(name: string): ReturnType<ReadSource>
  readProvider(id: string): readonly import("./semantic.js").EntityInput[]
  read: ReadSource & { json(path: string): Promise<unknown> }
}
function adapterContext(context: SourceContext): SourceAdapterContext {
  const read = Object.assign((path: string) => context.read(path), {
    async json(path: string): Promise<unknown> {
      const file = await context.read(path)
      try {
        return JSON.parse(file.text)
      } catch {
        throw new DocsError("DOCS_SOURCE_INVALID", "Expected valid JSON.", { source: path })
      }
    },
  })
  return {
    scope: context.scope,
    read,
    readSecret(reference) {
      if (!context.readSecret)
        throw new DocsError("DOCS_SOURCE_SECRET", "This source host does not provide secrets.")
      return context.readSecret(reference)
    },
    signal: context.signal,
    external(name) {
      if (!context.read.external)
        throw new DocsError("DOCS_SOURCE_PERMISSION", "No external input was granted.", {
          source: name,
        })
      return context.read.external(name)
    },
    selection: context.selection,
    get files() {
      return context.files
    },
    glob: context.glob,
    stat: context.stat,
    readDeclaration: context.readDeclaration,
    resolveSource: context.resolveSource,
    readProvider(id) {
      if (!context.readProvider)
        throw new DocsError("DOCS_SOURCE_MISSING", "No provider registry in this source context.", {
          source: id,
        })
      return context.readProvider(id)
    },
  }
}

type Seed = { id: string; source: string; title?: string }
type Discovery<Item extends Seed, Data> = {
  cache?: SourceCachePolicy
  options?: never
  id?: string
  discover(context: SourceAdapterContext): readonly Item[] | Promise<readonly Item[]>
  extract(seed: Item, context: SourceAdapterContext): Data | Promise<Data>
}
type LoadedRecord<Data> = Omit<Extract<Entry<Data>, { data: Data }>, "title"> & {
  title?: string
  document?: PageInput
}
type Loader<Options, Data> = {
  id?: string
  acceptsSelection?: boolean
  cache?: SourceCachePolicy
  options: StandardSchemaV1<any, Options>
  record?: StandardSchemaV1<any, Data>
  load(
    options: Options,
    context: SourceAdapterContext,
  ):
    { records: readonly LoadedRecord<Data>[] } | Promise<{ records: readonly LoadedRecord<Data>[] }>
}
type ConfiguredDiscovery<Item extends Seed, Options, Data> = Omit<Loader<Options, Data>, "load"> & {
  discover(
    options: Options,
    context: SourceAdapterContext,
  ): readonly Item[] | Promise<readonly Item[]>
  extract(seed: Item, context: SourceAdapterContext): Data | Promise<Data>
}
async function sourceValue<T>(
  schema: StandardSchemaV1<any, T>,
  value: unknown,
  source: string,
  field: string,
) {
  const result = await schema["~standard"].validate(value)
  if (result.issues) {
    const problem = result.issues[0]
    const path = problem?.path
      ?.map((item) => String(typeof item === "object" ? item.key : item))
      .join(".")
    throw new DocsError("DOCS_SOURCE_INVALID", problem?.message ?? "Invalid source data.", {
      source,
      field: path ? field + "." + path : field,
    })
  }
  return result.value
}

/** Discover and extract captured records, or configure a schema-validated, data-only loader. */
export function defineSource<Input, Item extends Seed, Options, Data>(
  adapter: ConfiguredDiscovery<Item, Options, Data> & { options: StandardSchemaV1<Input, Options> },
): (options: Input) => SourceInstance<Data>
export function defineSource<Input, Options, Data>(
  adapter: Loader<Options, Data> & { options: StandardSchemaV1<Input, Options> },
): (options: Input) => SourceInstance<Data>
export function defineSource<Item extends Seed, Data>(
  adapter: Discovery<Item, Data>,
): SourceInstance<Data>
export function defineSource<Item extends Seed, Options, Data>(
  adapter: Discovery<Item, Data> | Loader<Options, Data> | ConfiguredDiscovery<Item, Options, Data>,
): SourceInstance<Data> | ((options: any) => SourceInstance<Data>) {
  if (adapter.options)
    return (options: unknown) =>
      Object.assign(
        async (host: SourceContext) => {
          const context = adapterContext(host)
          const source = adapter.id ?? context.scope
          const config = await sourceValue(adapter.options, options, source, "options")
          const records =
            "load" in adapter
              ? (await adapter.load(config, context)).records
              : await Promise.all(
                  (await adapter.discover(config, context)).map(async (seed) => ({
                    ...seed,
                    data: await adapter.extract(seed, context),
                  })),
                )
          return Promise.all(
            records.map(async (record) => ({
              ...record,
              title: record.title ?? record.id,
              data: adapter.record
                ? await sourceValue(adapter.record, record.data, record.source ?? source, record.id)
                : record.data,
            })),
          )
        },
        {
          sourceId: adapter.id,
          acceptsSelection: adapter.acceptsSelection,
          ...(adapter.cache && { cache: { ...adapter.cache, options } }),
        },
      )
  return Object.assign(
    async (host: SourceContext) => {
      const context = adapterContext(host)
      const seeds = await adapter.discover(context)
      return Promise.all(
        seeds.map(async (seed) => ({
          ...seed,
          title: seed.title ?? seed.id,
          data: await adapter.extract(seed, context),
        })),
      )
    },
    { sourceId: adapter.id, cache: adapter.cache },
  )
}

/** Read original documents once; a template may also consume their title, metadata and authored body. */
export function files(pattern: string, options?: { exclude?: readonly string[] }) {
  const literal = pattern.split(/[*?{\[]/, 1)[0]!
  const prefix = literal.slice(0, literal.lastIndexOf("/") + 1)
  const source = async (context: SourceContext) =>
    Promise.all(
      context
        .glob(pattern, options)
        .filter((path) => /(?:\.mdx?|\.doc\.json)$/.test(path))
        .map(async (source) => {
          const page = readPage(
            context.scope + "/" + source.slice(prefix.length),
            (await context.read(source)).text,
            source,
          )
          const { id, title, slug, dimensions, dimensionDefinitions, description, meta, text } =
            page
          return {
            id,
            title,
            description,
            dimensions,
            dimensionDefinitions,
            slug,
            source,
            document: page,
            data: { title, body: text, meta },
          }
        }),
    )
  const directory = prefix.replace(/\/$/, "")
  return Object.assign(source, {
    documentScope: /^(?:[a-z0-9-]+\/)*[a-z0-9-]+$/.test(directory) ? directory : "docs",
  })
}

export function postTemplate(): Template<{ body: string }> {
  return {
    id: "post",
    source: "@docs-sdk-dev/core/authoring",
    revision: "1",
    sections: [{ id: "body", build: ({ data, source }) => ({ markdown: data.body, source }) }],
  }
}

/** A convention can supply the ID and resolve a referenced template's origin. */
export type SourceCollectionDefinition<Data> = Omit<SourceCollection<Data>, "id" | "template"> & {
  id?: string
  template?: TemplateDefinition<Data>
}
export type CollectionDefinition<Data> = Omit<Collection<Data>, "id" | "scope" | "template"> & {
  id?: string
  scope?: string
  template: TemplateDefinition<Data>
}

export function defineCollection<
  Data,
  From extends SourceCollection<NoInfer<Data>>["from"] = SourceCollection<Data>["from"],
>(
  collection: Omit<SourceCollection<NoInfer<Data>>, "template" | "from"> & {
    from: From
    template: Template<Data>
  },
): Omit<SourceCollection<Data>, "from"> & { from: From; template: Template<Data> }
export function defineCollection<Data>(collection: SourceCollection<Data>): SourceCollection<Data>
export function defineCollection<Data>(collection: Collection<Data>): Collection<Data>
export function defineCollection<
  Data,
  From extends SourceCollection<NoInfer<Data>>["from"] = SourceCollection<Data>["from"],
>(
  collection: Omit<SourceCollectionDefinition<NoInfer<Data>>, "template" | "from"> & {
    from: From
    template: TemplateDefinition<Data>
  },
): Omit<SourceCollectionDefinition<Data>, "from"> & {
  from: From
  template: TemplateDefinition<Data>
}
export function defineCollection<Data>(
  collection: SourceCollectionDefinition<Data>,
): SourceCollectionDefinition<Data>
export function defineCollection<Data>(
  collection: CollectionDefinition<Data>,
): CollectionDefinition<Data>
export function defineCollection<Data>(
  collection: SourceCollectionDefinition<Data> | CollectionDefinition<Data>,
) {
  return collection
}

export type ModuleDefinition = Pick<DocumentModule, "exports" | "imports">

export function defineModule<const Definition extends ModuleDefinition>(definition: Definition) {
  return definition
}

export interface ModuleMount {
  scope?: string
  version?: string
  inventoryRevision?: string
  siteUrl?: string
  /** Map upstream public names to page IDs at this mount; omitted exports stay private to the mount. */
  exports?: Readonly<Record<string, string>>
  /** Rename upstream edition dimensions into the host's context vocabulary. */
  dimensions?: Readonly<Record<string, string>>
}
export function workspace(pattern: string, mounts: Readonly<Record<string, ModuleMount>> = {}) {
  return { workspace: pattern, mounts }
}

export { legacyPages, type LegacyPage } from "./legacy-page.js"

export { defineClaim } from "./contracts.js"

export * from "./source-reference.js"
