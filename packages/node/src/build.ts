import {
  createSemanticIndexBuilder,
  createSearchRecordBuilder,
  createSemanticShardEncoder,
  DocsError,
  type ProjectionCache,
  type ProviderCacheStore,
} from "@docs-sdk-dev/core"
import {
  digest,
  loadProject,
  project,
  type Snapshot,
  type SourceHostOptions,
  type createPageAssemblyCache,
} from "./project.js"
import { openBuildCache, openProjectionCache } from "./projection-cache.js"
import { publicationOptions, publish, type OutputBuilders } from "./web.js"
import type { WithWeb } from "./web-adapter.js"
import type { OgCacheObservation } from "./metadata-publication.js"

export interface BuildOptions {
  projections?: ProjectionCache
  providers?: ProviderCacheStore
  assemblies?: ReturnType<typeof createPageAssemblyCache>
  builders?: OutputBuilders
  stateRoot?: string
  sourceHost?: SourceHostOptions
  ssr?: boolean
  accessSsr?: boolean
  withWeb?: WithWeb
  onOgCache?(document: string, observation: OgCacheObservation): void
}

export async function buildSnapshot(
  root: string,
  snapshot: Snapshot,
  {
    projections,
    providers,
    assemblies,
    builders = {},
    stateRoot = root,
    sourceHost = {},
    ssr,
    accessSsr,
    withWeb,
    onOgCache,
  }: BuildOptions = {},
) {
  const indexes = process.env.DOCS_SDK_INDEX_CACHE === "on"
  const isText = (value: unknown): value is string => typeof value === "string"
  const [disk, search, semantic, entityStore] = await Promise.all([
    !projections && process.env.DOCS_SDK_PROJECTION_CACHE === "on"
      ? openProjectionCache(stateRoot)
      : undefined,
    indexes && !builders.search ? openBuildCache(stateRoot, "search-text", isText) : undefined,
    indexes && !builders.semantic
      ? openBuildCache(stateRoot, "semantic-shards", isText)
      : undefined,
    !builders.entities && process.env.DOCS_SDK_INDEX_CACHE !== "off"
      ? openBuildCache(stateRoot, "semantic-entities", isText)
      : undefined,
  ])
  const outputBuilders = {
    entities:
      builders.entities ??
      (entityStore ? createSemanticIndexBuilder(entityStore.cache) : undefined),
    manifest: builders.manifest,
    search: search ? createSearchRecordBuilder(search.cache).records : builders.search,
    semantic: semantic
      ? createSemanticShardEncoder({ digest }, semantic.cache).encode
      : builders.semantic,
  }
  const entityStats = outputBuilders.entities?.stats()
  const sourceCache = assemblies?.sources?.begin()
  const pending = new Map<string, import("@docs-sdk-dev/core").ProviderCacheEntry>()
  const staged = providers && {
    get: (id: string, key: string) => providers.get(id, key),
    set: (id: string, entry: import("@docs-sdk-dev/core").ProviderCacheEntry) =>
      pending.set(id, entry),
  }
  const definition = await loadProject(root, snapshot, undefined, staged, false, {
    sourceCache,
    ...sourceHost,
  })
  const documents = await project(
    snapshot,
    definition,
    undefined,
    projections ?? disk?.cache,
    assemblies,
  ).compile()
  if (sourceHost.signal?.aborted)
    throw new DocsError("DOCS_SOURCE_CANCELLED", "Source extraction was cancelled.")
  const result = await publish(
    root,
    snapshot,
    documents,
    { ...publicationOptions(definition), ssr, onOgCache },
    outputBuilders,
    stateRoot,
    withWeb,
    accessSsr,
  )
  await Promise.all([disk?.save(), search?.save(), semantic?.save(), entityStore?.save()])
  if (providers) for (const [id, entry] of pending) await providers.set(id, entry)
  sourceCache?.commit()
  const after = outputBuilders.entities?.stats()
  const entityIndex = after &&
    entityStats && {
      reused: after.reused - entityStats.reused,
      compiled: after.compiled - entityStats.compiled,
    }
  const receipt = {
    ...result,
    ...(entityIndex && { entityIndex }),
    snapshotRevision: snapshot.revision,
    ...(disk && { projectionCache: disk.stats }),
    ...(search && { searchTextCache: search.stats }),
    ...(semantic && { semanticShardCache: semantic.stats }),
  }
  if (!snapshot.files.has("docs.config.ts") && snapshot.files.has("content/project.ts"))
    return {
      ...receipt,
      configMigration:
        "Move named exports from content/project.ts into defineConfig() in docs.config.ts. Return collections directly in an array.",
    }
  return receipt
}
