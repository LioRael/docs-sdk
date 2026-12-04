import { projectDerivationOptions } from "@docs-sdk-dev/node/internal/derivations"
import {
  buildSemanticIndex,
  checkContracts,
  documentationDiagnostics,
  isDocsError,
  sortDocumentationDiagnostics,
  type DocumentationDiagnostic,
  type DocsError,
} from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { assetFiles, checkSite, siteSettings } from "./web.js"
import { captureExpected, digest, loadProject, project } from "@docs-sdk-dev/node/internal/project"
import {
  compileProjectNavigation,
  planPublicationAccess,
  publicationAssetBytes,
  publicPublicationAccess,
} from "@docs-sdk-dev/node/internal/access-publication"

import { prepareMetadata } from "@docs-sdk-dev/node/internal/metadata-publication"

/** The same deterministic observations are available in CI, the workstation and an explicitly discovered agent operation. */
export async function diagnose(root: string, expectedSnapshot?: string) {
  const snapshot = await captureExpected(root, expectedSnapshot)
  const result = (diagnostics: ReturnType<typeof documentationDiagnostics>) => ({
    snapshotRevision: snapshot.revision,
    status: diagnostics.some((item) => item.severity === "error" && !item.waived) ? "fail" : "pass",
    diagnostics,
  })
  try {
    const definition = await loadProject(root, snapshot)
    const documents = await project(snapshot, definition).compile()
    const errors: DocsError[] = []
    const metadataFindings: DocumentationDiagnostic[] = []
    try {
      const plan = planPublicationAccess(definition, documents, snapshot)
      const publicFiles = plan
        ? [...publicationAssetBytes(definition, snapshot).keys()].map((path) => "public" + path)
        : assetFiles(snapshot, definition.providerAssets)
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
    const { index, diagnostics, derivations } = buildSemanticIndex(documents, {
      digest,
      registry: definition.registry,
      entities: definition.entities,
      derivations: projectDerivationOptions(snapshot, definition),
      relations: definition.relations,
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
          providers: definition.providerReceipts,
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
