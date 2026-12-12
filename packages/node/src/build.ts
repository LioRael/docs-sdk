import { openBuildMarkdownParser } from "./build-markdown-parser.js"
import { prepareProjectAnalysis } from "./project-analysis.js"
import { relative, resolve, sep } from "node:path"
import {
  createDocumentationEvents,
  createProjectionCache,
  createSemanticIndexBuilder,
  createSearchRecordBuilder,
  createSemanticShardEncoder,
  DocsError,
  type ProjectionCache,
  type DocumentationEventSink,
} from "@docs-sdk-dev/core"
import {
  digest,
  type Snapshot,
  type SourceHostOptions,
  createPageAssemblyCache,
} from "./project.js"
import { openCompilationStores } from "./projection-cache.js"
import { publicationOptions, publish, type OutputBuilders } from "./web.js"
import type { WithWeb } from "./web-adapter.js"
import type { OgCacheObservation } from "./metadata-publication.js"
import type { PublicationRecord } from "./publications.js"

import { startBuildPhase, type BuildPhaseProfile } from "./build-phases.js"
export { buildPhases, startBuildPhase, type BuildPhaseProfile } from "./build-phases.js"

export interface BuildOptions {
  phasesMs?: BuildPhaseProfile
  includeDrafts?: boolean
  editorSource?: boolean
  experimentalMarkdown?: boolean
  projections?: ProjectionCache
  assemblies?: ReturnType<typeof createPageAssemblyCache>
  builders?: OutputBuilders
  stateRoot?: string
  sourceHost?: SourceHostOptions
  ssr?: boolean
  requestOnly?: boolean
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
    editorSource,
    experimentalMarkdown,
    projections,
    assemblies,
    builders = {},
    stateRoot = root,
    sourceHost = {},
    ssr,
    requestOnly,
    accessSsr,
    withWeb,
    onOgCache,
    events: sink,
    onEventError,
  }: BuildOptions = {},
) {
  const parsePlainMarkdown = experimentalMarkdown ? await openBuildMarkdownParser(root) : undefined
  // Until the build cache can attest an opt-in project's parser binary, do not
  // read or write persistent projections or assemblies across parsers.
  const canReuseCompiled = parsePlainMarkdown === undefined
  const indexes = process.env.DOCS_SDK_INDEX_CACHE === "on"
  const cachesOpened = startBuildPhase(phasesMs, "openCaches")
  const stores = await openCompilationStores(stateRoot, {
    projections: canReuseCompiled && !projections && process.env.DOCS_SDK_PROJECTION_CACHE === "on",
    assemblies:
      canReuseCompiled &&
      !assemblies &&
      !sourceHost.sourceAccess &&
      process.env.DOCS_SDK_ASSEMBLY_CACHE === "on",
    entities: !builders.entities && process.env.DOCS_SDK_INDEX_CACHE !== "off",
    search: indexes && !builders.search,
    shards: indexes && !builders.semantic,
  })
  const { projections: disk, entities: entityStore, search, shards: semantic } = stores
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
  const pageAssemblies =
    (canReuseCompiled ? assemblies : undefined) ??
    (stores.assemblies &&
      createPageAssemblyCache({ persisted: stores.assemblies.cache, cacheSources: false }))
  const projectLoaded = startBuildPhase(phasesMs, "loadProject")
  const analysis = await prepareProjectAnalysis(root, snapshot, {
    sourceHost,
    includeDrafts,
    // Page compilers share route-independent Markdown, including grouped example fallbacks,
    // even when the persistent projection cache is disabled.
    projections: canReuseCompiled
      ? (projections ?? disk?.cache ?? createProjectionCache())
      : undefined,
    editorSource,
    assemblies: pageAssemblies,
    parsePlainMarkdown,
    sourceAssemblies: assemblies,
  })
  const { definition } = analysis
  projectLoaded?.()
  const { compile } = analysis
  const deliver = (
    documents: Awaited<ReturnType<typeof compile>>,
    observeDocuments?: (previous: PublicationRecord, current: PublicationRecord) => Promise<void>,
  ) =>
    publish(
      root,
      snapshot,
      documents,
      { ...publicationOptions(definition), ssr, requestOnly, onOgCache },
      outputBuilders,
      stateRoot,
      withWeb,
      accessSsr,
      observeDocuments,
    )
  const finish = async () => {
    await stores.save()
    await analysis.commitSources()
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
          projectDeclarations(
            { snapshot, definition, documents },
            relative(resolve(stateRoot, ".docs-sdk"), root).split(sep).join("/"),
          ),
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
