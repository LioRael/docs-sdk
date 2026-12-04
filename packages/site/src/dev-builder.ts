import {
  createSemanticIndexBuilder,
  createManifestBuilder,
  createSemanticShardEncoder,
  createSearchRecordBuilder,
  createProjectionCache,
  DocsError,
  type ProviderCache,
} from "@docs-sdk-dev/core"
import { buildSite } from "./build.js"
import { digest, createPageAssemblyCache } from "@docs-sdk-dev/node/internal/project"
import { StaleCommonJsModule } from "@docs-sdk-dev/node/internal/project-commonjs"
import type { DevEvent, DevMessage } from "./dev.js"
import type { OgCacheObservation } from "@docs-sdk-dev/node/internal/metadata-publication"

export interface DevOgCache {
  revision: string
  documents: Record<string, OgCacheObservation>
}

export type DevBuildReply =
  | { event: Omit<DevEvent, "ms">; ogCache: DevOgCache; proxy?: Readonly<Record<string, string>> }
  | { event: Extract<DevMessage, { type: "failed" }>; refreshCommonJs: boolean }

export function createDevBuilder(root: string) {
  const entities = createSemanticIndexBuilder()
  const manifest = createManifestBuilder()
  const semantic = createSemanticShardEncoder({ digest })
  const search = createSearchRecordBuilder()
  const assemblies = createPageAssemblyCache()
  const projections = createProjectionCache()
  const providers: ProviderCache = new Map()
  return async function build(): Promise<DevBuildReply> {
    const sourceStats = assemblies.sources!.stats()
    const previousPages = assemblies.stats()
    const previousCollections = assemblies.collectionStats()
    const before = projections.stats()
    try {
      const ogCache: DevOgCache["documents"] = Object.create(null)
      const result = await buildSite(root, {
        accessSsr: true,
        projections,
        providers,
        assemblies,
        builders: { entities, manifest, search: search.records, semantic: semantic.encode },
        onOgCache(document, observation) {
          ogCache[document] = observation
        },
      })
      const after = projections.stats(),
        sourceAfter = assemblies.sources!.stats()
      return {
        ogCache: { revision: result.buildRevision, documents: ogCache },
        proxy: result.devProxy,
        event: {
          type: "built",
          documents: result.documents,
          webCache: result.webCache,
          ...(result.webCacheReason && { webCacheReason: result.webCacheReason }),
          entities: result.entityIndex,
          compiledExamples: result.compiledExamples,
          ...(result.serverDirectory && { accessAware: true }),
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
          projections: { reused: after.hits - before.hits, compiled: after.misses - before.misses },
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
