import {
  checkContracts,
  documentationDiagnostics,
  isDocsError,
  sortDocumentationDiagnostics,
  type DocumentationDiagnostic,
  type DocsError,
} from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { assetFiles, checkSite, siteSettings } from "./web.js"
import {
  captureExpected,
  prepareProjectAnalysis,
  type Snapshot,
} from "@docs-sdk-dev/node/internal/project"
import {
  compileProjectNavigation,
  planPublicationAccess,
  publicationAssetBytes,
  publicPublicationAccess,
} from "@docs-sdk-dev/node/internal/publication"

import { analyzeProjectSemantics } from "@docs-sdk-dev/node/internal/project"
import { prepareMetadata } from "@docs-sdk-dev/node/internal/site-build"

/** The same deterministic observations are available in CI, the workstation and an explicitly discovered agent operation. */
export async function diagnose(root: string, expectedSnapshot?: string) {
  return diagnoseSnapshot(root, await captureExpected(root, expectedSnapshot))
}

export async function diagnoseSnapshot(
  root: string,
  snapshot: Snapshot,
  observe?: (details: {
    restricted: boolean
    documents: import("@docs-sdk-dev/core").Document[]
    analysis: Awaited<ReturnType<typeof prepareProjectAnalysis>>
  }) => Promise<void>,
) {
  const result = (diagnostics: ReturnType<typeof documentationDiagnostics>) => ({
    snapshotRevision: snapshot.revision,
    status: diagnostics.some((item) => item.severity === "error" && !item.waived) ? "fail" : "pass",
    diagnostics,
  })
  try {
    const analysis = await prepareProjectAnalysis(root, snapshot)
    const { definition, model } = analysis
    const documents = await model.compile()
    const errors: DocsError[] = []
    const metadataFindings: DocumentationDiagnostic[] = []
    try {
      const plan = planPublicationAccess(definition, documents, snapshot)
      await observe?.({ restricted: !!plan, documents, analysis })
      const publicFiles = plan
        ? [...publicationAssetBytes(definition, snapshot).keys()].map((path) => "public" + path)
        : assetFiles(snapshot, definition.sourceAssets)
      checkSite(documents, definition.redirects, publicFiles, definition)
      const settings = siteSettings(
        definition.site,
        publicFiles,
        snapshot.files.has("site/style.css"),
      )
      const view = plan && publicPublicationAccess(plan, documents)
      const metadata = await prepareMetadata({
        checkOnly: true,
        root,
        snapshot,
        definition,
        documents: view ? view.documents : documents,
        site: { name: settings.title, root: settings.root, image: settings.image },
        access: plan && view ? { plan, view } : undefined,
      })
      for (const [document, page] of Object.entries(metadata.pages)) {
        for (const diagnostic of page.diagnostics ?? []) {
          metadataFindings.push({
            domain: "metadata",
            code: diagnostic.code,
            message: diagnostic.message,
            severity: "warning",
            location: { document, source: diagnostic.source },
            detail: diagnostic,
          })
        }
      }
    } catch (error) {
      if (!isDocsError(error)) throw error
      errors.push(error)
    }
    const { index, diagnostics, derivations } = analyzeProjectSemantics(documents, definition, {
      snapshot,
    })
    try {
      compileProjectNavigation(definition, documents, index, snapshot)
    } catch (error) {
      if (!isDocsError(error)) throw error
      errors.push(error)
    }
    const { findings } = checkContracts(index, createSemanticReader(index), {
      config: definition.contracts,
      additionalContracts: definition.contractRules,
      derivations: derivations?.rows,
    })
    return result(
      sortDocumentationDiagnostics([
        ...metadataFindings,
        ...documentationDiagnostics({
          findings,
          documents,
          // Collection Sources report their warnings too, not only the Sources the output publishes.
          sources: [
            ...new Set([
              ...(definition.publishedSources ?? []),
              ...(definition.sourceDiagnostics?.() ?? []),
            ]),
          ],
          semantic: diagnostics,
          errors,
        }),
      ]),
    )
  } catch (error) {
    if (!isDocsError(error)) throw error
    return result(documentationDiagnostics({ errors: [error] }))
  }
}
