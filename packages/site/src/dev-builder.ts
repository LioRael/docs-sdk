import { resolveWorkbenchEditor } from "./workbench-compile.js"
import { stat } from "node:fs/promises"
import { join } from "node:path"
import { siteWeb } from "./web.js"
import {
  createSemanticIndexBuilder,
  createManifestBuilder,
  createSemanticShardEncoder,
  createSearchRecordBuilder,
  createProjectionCache,
  DocsError,
} from "@docs-sdk-dev/core"
import {
  capture,
  digest,
  createPageAssemblyCache,
  StaleCommonJsModule,
} from "@docs-sdk-dev/node/internal/project"
import type { DevEvent, DevMessage } from "./dev.js"
import {
  buildSnapshot,
  openCompilationStores,
  siteAccessFile,
  type OgCacheObservation,
} from "@docs-sdk-dev/node/internal/site-build"

export interface DevOgCache {
  revision: string
  documents: Record<string, OgCacheObservation>
}

export type DevBuildReply =
  | {
      event: Omit<DevEvent, "ms">
      ogCache: DevOgCache
      sourceRevisions?: Record<string, string>
      proxy?: Readonly<Record<string, string>>
    }
  | { event: Extract<DevMessage, { type: "failed" }>; refreshCommonJs: boolean }

async function openDevCaches(root: string) {
  const stores = await openCompilationStores(root, {
    shards: process.env.DOCS_SDK_INDEX_CACHE === "on",
  })
  const disk = stores.projections
  return {
    projections: disk ? { ...disk.cache, stats: () => disk.stats } : createProjectionCache(),
    assemblies: createPageAssemblyCache({
      persisted: stores.assemblies?.cache,
      declarationRoot: root,
    }),
    builders: {
      entities: createSemanticIndexBuilder(stores.entities?.cache),
      manifest: createManifestBuilder(),
      semantic: createSemanticShardEncoder({ digest }, stores.shards?.cache).encode,
      search: createSearchRecordBuilder(stores.search?.cache).records,
    },
    save: stores.save,
  }
}

export function devStateRoot(root: string, ssr: boolean) {
  return ssr ? join(root, ".docs-sdk", "dev-ssr") : root
}

export function createDevBuilder(root: string, ssr = false, workbench = false) {
  const stateRoot = devStateRoot(root, ssr)
  const editor = workbench && Boolean(resolveWorkbenchEditor(root))
  let caches: ReturnType<typeof openDevCaches> | undefined
  return async function build(): Promise<DevBuildReply> {
    try {
      const [{ projections, assemblies, builders, save }, snapshot] = await Promise.all([
        (caches ??= openDevCaches(stateRoot)),
        capture(root),
      ])
      const sourceStats = assemblies.sources!.stats()
      const previousPages = assemblies.stats()
      const previousCollections = assemblies.collectionStats()
      const { hits, misses } = projections.stats()
      const ogCache = Object.create(null) as DevOgCache["documents"]
      const result = await buildSnapshot(root, snapshot, {
        // The source panel guards drafts even without the optional inline editor.
        withWeb: siteWeb(ssr || workbench, workbench),
        includeDrafts: true,
        editorSource: editor,
        accessSsr: true,
        ...(ssr && { ssr, requestOnly: true, stateRoot }),
        projections,
        assemblies,
        builders,
        onOgCache(document, observation) {
          ogCache[document] = observation
        },
      })
      const accessAware =
        result.serverDirectory &&
        (await stat(join(stateRoot, result.serverDirectory, siteAccessFile)).then(
          () => true,
          () => false,
        ))
      await save()
      const after = projections.stats(),
        sourceAfter = assemblies.sources!.stats()
      return {
        ogCache: { revision: result.buildRevision, documents: ogCache },
        // Keep local input digests with the dev build, including template pages
        // whose published sections do not carry the authored Markdown revision.
        sourceRevisions: workbench
          ? Object.fromEntries(
              [...snapshot.files]
                .filter(([name, input]) => /^content\/.+\.mdx?$/.test(name) && !input.git)
                .map(([name, input]) => [name, input.revision]),
            )
          : undefined,
        proxy: result.devProxy,
        event: {
          type: "built",
          documents: result.documents,
          webCache: result.webCache,
          ...(result.webCacheReason && { webCacheReason: result.webCacheReason }),
          entities: result.entityIndex,
          compiledExamples: result.compiledExamples,
          ...(accessAware && { accessAware: true }),
          sources: {
            reused: sourceAfter.hits - sourceStats.hits,
            stored: sourceAfter.loads - sourceStats.loads,
          },
          collections: {
            reused: assemblies.collectionStats().reused - previousCollections.reused,
            compiled: assemblies.collectionStats().compiled - previousCollections.compiled,
          },
          pages: {
            reused: assemblies.stats().reused - previousPages.reused,
            compiled: assemblies.stats().compiled - previousPages.compiled,
          },
          projections: { reused: after.hits - hits, compiled: after.misses - misses },
        },
      }
    } catch (error) {
      return {
        event: devBuildFailure(error),
        refreshCommonJs: error instanceof StaleCommonJsModule,
      }
    }
  }
}

export function devBuildFailure(error: unknown): Extract<DevMessage, { type: "failed" }> {
  const location = error instanceof DocsError ? error.location : {}
  return {
    type: "failed",
    code: error instanceof DocsError ? error.code : "DOCS_BUILD_FAILED",
    message: error instanceof Error ? error.message : String(error),
    ...(location.source ? { source: location.source } : {}),
    ...(location.line ? { line: location.line } : {}),
  }
}
