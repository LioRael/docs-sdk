import { resolve } from "node:path"
import {
  createDocumentationEvents,
  createSemanticIndexBuilder,
  createSearchRecordBuilder,
  createSemanticShardEncoder,
  DocsError,
  type ProjectionCache,
  type DocumentationEventSink,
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
import type { PublicationRecord } from "./publications.js"

export const buildPhases = [
  "capture",
  "openCaches",
  "loadProject",
  "compile",
  "publish",
  "commitCaches",
] as const

type BuildPhase = (typeof buildPhases)[number]
export type BuildPhaseProfile = Partial<Record<BuildPhase, number>>

export function startBuildPhase(profile: BuildPhaseProfile | undefined, phase: BuildPhase) {
  if (!profile) return
  const started = performance.now()
  return () => {
    profile[phase] = Math.round((performance.now() - started) * 100) / 100
  }
}

export interface BuildOptions {
  phasesMs?: BuildPhaseProfile
  includeDrafts?: boolean
  projections?: ProjectionCache
  assemblies?: ReturnType<typeof createPageAssemblyCache>
  builders?: OutputBuilders
  stateRoot?: string
  sourceHost?: SourceHostOptions
  ssr?: boolean
  accessSsr?: boolean
  withWeb?: WithWeb
  onOgCache?(document: string, observation: OgCacheObservation): void
  events?: DocumentationEventSink
  onEventError?: NonNullable<Parameters<typeof createDocumentationEvents<"build">>[1]>["onError"]
}

export async function buildSnapshot(
  root: string,
  snapshot: Snapshot,
  {
    phasesMs,
    includeDrafts,
    projections,
    assemblies,
    builders = {},
    stateRoot = root,
    sourceHost = {},
    ssr,
    accessSsr,
    withWeb,
    onOgCache,
    events: sink,
    onEventError,
  }: BuildOptions = {},
) {
  const indexes = process.env.DOCS_SDK_INDEX_CACHE === "on"
  const isText = (value: unknown): value is string => typeof value === "string"
  const cachesOpened = startBuildPhase(phasesMs, "openCaches")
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
  cachesOpened?.()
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
  const projectLoaded = startBuildPhase(phasesMs, "loadProject")
  const definition = await loadProject(root, snapshot, undefined, false, {
    sourceCache,
    generationExecutor: assemblies?.generation,
    ...sourceHost,
    includeDrafts,
  })
  projectLoaded?.()
  const compile = () =>
    project(snapshot, definition, undefined, projections ?? disk?.cache, assemblies, {
      includeDrafts,
    }).compile()
  const deliver = (
    documents: Awaited<ReturnType<typeof compile>>,
    observeDocuments?: (previous: PublicationRecord, current: PublicationRecord) => Promise<void>,
  ) =>
    publish(
      root,
      snapshot,
      documents,
      { ...publicationOptions(definition), ssr, onOgCache },
      outputBuilders,
      stateRoot,
      withWeb,
      accessSsr,
      observeDocuments,
    )
  const finish = async () => {
    await Promise.all([disk?.save(), search?.save(), semantic?.save(), entityStore?.save()])
    await sourceCache?.commit()
  }
  const subscriptions = definition.registry?.ordered.filter((extension) => extension.events)
  const lifecycle =
    sink || subscriptions?.length
      ? createDocumentationEvents("build", { onError: onEventError })
      : undefined
  if (sink) lifecycle?.subscribe(sink)
  for (const extension of subscriptions ?? []) lifecycle?.use(extension.events!)
  const delivery = { visibility: "host", signal: sourceHost.signal } as const
  const current = { snapshotRevision: snapshot.revision }
  const trackChanges =
    lifecycle && (sink || subscriptions?.some(({ events }) => events?.["document.changed"]))
      ? async (before: PublicationRecord, after: PublicationRecord) => {
          try {
            const { publicationDocumentChanges } = await import("./document-change-events.js")
            for (const change of await publicationDocumentChanges(stateRoot, before, after))
              await lifecycle.emit("document.changed", change, {
                visibility: "public",
                signal: sourceHost.signal,
              })
          } catch (error) {
            try {
              onEventError?.("document.changed", error)
            } catch {
              // A diagnostic sink does not affect publication.
            }
          }
        }
      : undefined
  const run = async () => {
    await lifecycle?.emit("build.started", current, delivery)
    try {
      const compiled = startBuildPhase(phasesMs, "compile")
      const documents = await compile()
      compiled?.()
      if (sourceHost.signal?.aborted)
        throw new DocsError("DOCS_SOURCE_CANCELLED", "Source extraction was cancelled.")
      await lifecycle?.emit("publication.started", current, delivery)
      const published = startBuildPhase(phasesMs, "publish")
      const result = await deliver(documents, trackChanges).catch(async (error) => {
        await lifecycle?.emit("publication.failed", current, delivery)
        throw error
      })
      published?.()
      await lifecycle?.emit(
        "publication.completed",
        { buildRevision: result.buildRevision, inventoryRevision: result.inventoryRevision },
        delivery,
      )
      const committed = startBuildPhase(phasesMs, "commitCaches")
      const { projectDeclarations, writeProjectDeclarations } = await import("./project-symbols.js")
      await Promise.all([
        finish(),
        writeProjectDeclarations(
          resolve(stateRoot, ".docs-sdk/project.d.ts"),
          projectDeclarations({ snapshot, definition, documents }),
        ),
      ])
      committed?.()
      await lifecycle?.emit(
        "build.completed",
        { ...current, buildRevision: result.buildRevision },
        delivery,
      )
      return result
    } catch (error) {
      await lifecycle?.emit("build.failed", current, delivery)
      throw error
    }
  }
  const result = await run()
  const after = outputBuilders.entities?.stats()
  const entityIndex = after &&
    entityStats && {
      reused: after.reused - entityStats.reused,
      compiled: after.compiled - entityStats.compiled,
    }
  const receipt = {
    ...result,
    ...(phasesMs && { phasesMs }),
    ...(entityIndex && { entityIndex }),
    snapshotRevision: snapshot.revision,
    ...(disk && { projectionCache: disk.stats }),
    ...(search && { searchTextCache: search.stats }),
    ...(semantic && { semanticShardCache: semantic.stats }),
  }
  return receipt
}
