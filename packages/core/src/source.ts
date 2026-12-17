import { DocsError, type Entry, type ReadSource } from "./model.js"
import type { PageInput } from "./template.js"
import type { StandardSchemaV1 } from "./frontmatter.js"
import { accessRules, type AccessRule, type AccessRules } from "./access.js"
import { contentAccessSegments, markdownAccessSegments } from "./access-content.js"
import type { EntityInput, RelationContribution } from "./semantic.js"
import type { SourceDiagnostic, SourceDeclaration } from "@docs-sdk-dev/reader"

/** Carry the restrictions of every part when a producer consumes the whole source document. */
export function sourceDocumentAccess(page: PageInput) {
  const rules = [
    ...accessRules(page.access, page.file),
    ...accessRules(page.editionAccess, page.file),
    ...(page.inheritedAccess ?? []),
    ...Object.values(page.sectionAccess ?? {}).flatMap((rule) => accessRules(rule, page.file)),
  ]
  if (page.text !== undefined && !page.literal)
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
  readSource?<T>(source: SourceInstance<T>, options?: { scope?: string }): Promise<SourceOutput<T>>
  scope: string
  /** Stable ancestor keys when this Source enumerates a dynamic directory. */
  routeParameters?: Readonly<Record<string, string>>
  generation?: {
    executor: import("./generation.js").GenerationExecutor
    authority?: string
    revision?: string
  }
  readMetadataModule?(path: string): Promise<unknown>
  /** Optional exact-match terms for adapters that explicitly support selection pushdown. */
  selection?: import("@docs-sdk-dev/reader/collection").FieldSelection
  read: ReadSource
  /** Optional synchronous host for TypeScript declaration and package metadata probes. */
  readDeclaration?(virtualPath: string): { text: string; revision: string } | undefined
  /** Reuse a portable extraction keyed by its implementation and options. Read its inputs only through the supplied reader. */
  memoizeDeclarations?<T>(
    key: string,
    extract: (read: NonNullable<SourceContext["readDeclaration"]>) => T | Promise<T>,
  ): Promise<T>
  /** Reconstruct the captured revision before a staged file write. */
  snapshotRevisionWith?(path: string, previousRevision?: string): string
  files: readonly string[]
  glob(pattern: string, options?: { exclude?: readonly string[] }): readonly string[]
  stat(path: string): Promise<{ revision: string } | undefined>
}

export type SourceRecord<Data> = Entry<Data> & {
  document?: PageInput
  example?: import("./source-reference.js").DefinedExample
  assets?: readonly SourceAsset[]
}
/** The adapter promises deterministic records using only its options and tracked SourceContext inputs. */
export interface SourceCachePolicy {
  version: string
  inputs: "context"
  permissions?: string
}
export interface SourceAsset {
  path: string
  bytes: Uint8Array
  access?: AccessRule
  inheritedAccess?: AccessRules
}

export interface SourceOutput<Data> {
  records: readonly SourceRecord<Data>[]
  /** Confirm the exact scalar predicate executed by the producer for this result. */
  appliedWhere?: import("@docs-sdk-dev/reader/collection").FieldSelection
  facts?: readonly EntityInput[]
  relations?: readonly RelationContribution[]
  assets?: readonly SourceAsset[]
  diagnostics?: readonly SourceDiagnostic[]
}

type SourceResult<Data> = Omit<SourceOutput<Data>, "records"> & {
  records?: SourceOutput<Data>["records"]
}

type SourceRecordSchema<Data> = StandardSchemaV1<unknown, Data> &
  Partial<
    Pick<import("./schema.js").PortableSchema<unknown, Data>, "jsonSchema" | "outputJsonSchema">
  >

interface SourceOptions {
  readonly sourceId?: string
  readonly inputs?: readonly (string | import("./source-reference.js").FileSource)[]
  readonly declaration?: SourceDeclaration
  readonly implementationRevision?: string
  readonly documentScope?: string
  readonly exampleSource?: true
  readonly acceptsSelection?: boolean
  readonly cache?: SourceCachePolicy & { options?: unknown }
}

/** A configured producer. Hosts provide the capture and authority at execution. */
export interface SourceInstance<Data> extends SourceOptions {
  readonly kind: "docs-source"
  readonly recordSchema?: SourceRecordSchema<Data>
  load(context: SourceContext): Promise<SourceOutput<Data>>
}

export function isSource(value: unknown): value is SourceInstance<any> {
  return !!value && typeof value === "object" && "kind" in value && value.kind === "docs-source"
}

export interface SourceAdapterContext extends SourceContext {
  readSecret(reference: SecretReference): string
  external(name: string): ReturnType<ReadSource>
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
    routeParameters: context.routeParameters,
    generation: context.generation,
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
    memoizeDeclarations: context.memoizeDeclarations,
    readSource: context.readSource,
    snapshotRevisionWith: context.snapshotRevisionWith,
    readMetadataModule: context.readMetadataModule,
  }
}

type Seed = { id: string; source: string; title?: string }
type Discovery<Item extends Seed, Data> = {
  cache?: SourceCachePolicy
  options?: never
  id?: string
  load?: never
  discover(context: SourceAdapterContext): readonly Item[] | Promise<readonly Item[]>
  extract(seed: Item, context: SourceAdapterContext): Data | Promise<Data>
}
type LoadedRecord<Data> = Omit<Extract<Entry<Data>, { data: Data }>, "title"> & {
  title?: string
  document?: PageInput
}
type LoadedResult<Data> = Omit<SourceOutput<Data>, "records"> & {
  records?: readonly LoadedRecord<Data>[]
}
type Loader<Options, Data, RecordInput = Data> = {
  id?: string
  acceptsSelection?: boolean
  cache?: SourceCachePolicy
  options: StandardSchemaV1<unknown, Options>
  record?: SourceRecordSchema<Data>
  discover?: never
  extract?: never
  load(
    options: Options,
    context: SourceAdapterContext,
  ): LoadedResult<RecordInput> | Promise<LoadedResult<RecordInput>>
}
type ConfiguredDiscovery<Item extends Seed, Options, Data, RecordInput = Data> = Omit<
  Loader<Options, Data, RecordInput>,
  "load" | "discover" | "extract"
> & {
  load?: never
  discover(
    options: Options,
    context: SourceAdapterContext,
  ): readonly Item[] | Promise<readonly Item[]>
  extract(seed: Item, context: SourceAdapterContext): RecordInput | Promise<RecordInput>
}
async function sourceValue<T>(
  schema: StandardSchemaV1<unknown, T>,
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

type DirectSource<Data> = SourceOptions & {
  load(context: SourceContext): SourceResult<Data> | Promise<SourceResult<Data>>
  options?: never
  discover?: never
  extract?: never
}

/** Define one configured loader or configure an adapter with validated options. */
export function defineSource<Input, Item extends Seed, Options, Data, RecordInput = Data>(
  adapter: ConfiguredDiscovery<Item, Options, Data, NoInfer<RecordInput>> & {
    options: StandardSchemaV1<Input, Options>
    record: StandardSchemaV1<RecordInput, Data>
  },
): (options: Input) => SourceInstance<Data>
export function defineSource<Input, Options, Data, RecordInput = Data>(
  adapter: Loader<Options, Data, NoInfer<RecordInput>> & {
    options: StandardSchemaV1<Input, Options>
    record: StandardSchemaV1<RecordInput, Data>
  },
): (options: Input) => SourceInstance<Data>
export function defineSource<Input, Item extends Seed, Options, Data>(
  adapter: ConfiguredDiscovery<Item, Options, Data> & {
    options: StandardSchemaV1<Input, Options>
  },
): (options: Input) => SourceInstance<Data>
export function defineSource<Input, Options, Data>(
  adapter: Loader<Options, Data> & {
    options: StandardSchemaV1<Input, Options>
  },
): (options: Input) => SourceInstance<Data>
export function defineSource<Item extends Seed, Data>(
  adapter: Discovery<Item, Data>,
): SourceInstance<Data>
export function defineSource<Data>(adapter: DirectSource<Data>): SourceInstance<Data>
export function defineSource<Item extends Seed, Options, Data, RecordInput>(
  adapter:
    | DirectSource<Data>
    | Discovery<Item, Data>
    | Loader<Options, Data, Data | RecordInput>
    | ConfiguredDiscovery<Item, Options, Data, Data | RecordInput>,
): SourceInstance<Data> | ((options: any) => SourceInstance<Data>) {
  if (adapter.options)
    return (options: unknown) => ({
      kind: "docs-source",
      sourceId: adapter.id,
      acceptsSelection: adapter.acceptsSelection,
      ...(adapter.record && { recordSchema: adapter.record }),
      ...(adapter.cache && { cache: { ...adapter.cache, options } }),
      async load(host: SourceContext) {
        const context = adapterContext(host)
        const source = adapter.id ?? context.scope
        const config = await sourceValue(adapter.options, options, source, "options")
        const output = adapter.load
          ? await adapter.load(config, context)
          : {
              records: await Promise.all(
                (await adapter.discover(config, context)).map(async (seed) => ({
                  ...seed,
                  data: await adapter.extract(seed, context),
                })),
              ),
            }
        return {
          ...output,
          records: await Promise.all(
            (output.records ?? []).map(async (record) => ({
              ...record,
              title: record.title ?? record.id,
              data: adapter.record
                ? await sourceValue(adapter.record, record.data, record.source ?? source, record.id)
                : (record.data as Data),
            })),
          ),
        }
      },
    })
  if (adapter.load) {
    const { load, ...options } = adapter
    return {
      ...options,
      kind: "docs-source",
      async load(context) {
        const inputs = options.inputs?.map((input) =>
          typeof input === "string" ? input : input.path,
        )
        if (inputs) {
          if (inputs.some((path) => !path) || new Set(inputs).size !== inputs.length)
            throw new DocsError("DOCS_SOURCE_INPUT", "Expected distinct nonempty input paths.", {
              source: options.sourceId,
            })
          await Promise.all(inputs.map(context.read))
        }
        const result = await load(context)
        const output = { ...result, records: result.records ?? [] }
        return output
      },
    }
  }
  return {
    kind: "docs-source",
    sourceId: adapter.id,
    cache: adapter.cache,
    async load(host) {
      const context = adapterContext(host)
      const seeds = await adapter.discover(context)
      return {
        records: await Promise.all(
          seeds.map(async (seed) => ({
            ...seed,
            title: seed.title ?? seed.id,
            data: await adapter.extract(seed, context),
          })),
        ),
      }
    },
  }
}

export type { SourceReceipt } from "@docs-sdk-dev/reader"

/** Use already available records or resolve them through the same captured Source host. */
export function inlineSource<Data>(
  entries:
    | readonly SourceRecord<Data>[]
    | ((
        context: SourceContext,
      ) => readonly SourceRecord<Data>[] | Promise<readonly SourceRecord<Data>[]>),
) {
  return defineSource<Data>({
    async load(context) {
      return { records: typeof entries === "function" ? await entries(context) : entries }
    },
  })
}
