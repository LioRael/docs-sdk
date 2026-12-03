import {
  buildSemanticIndex,
  checkContracts,
  createSemanticReader,
  documentationDiagnostics,
  isDocsError,
  type DocsError,
} from "@docs-sdk-dev/core"
import { assetFiles, checkSite, siteSettings } from "./web.js"
import { captureExpected, digest, loadProject, project } from "@docs-sdk-dev/node/internal/project"
import {
  planPublicationAccess,
  publicationAssetBytes,
} from "@docs-sdk-dev/node/internal/access-publication"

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
    try {
      const plan = planPublicationAccess(definition, documents, snapshot)
      const publicFiles = plan
        ? [...publicationAssetBytes(definition, snapshot).keys()].map((path) => "public" + path)
        : assetFiles(snapshot, definition.providerAssets)
      checkSite(documents, definition.redirects, publicFiles, definition)
      siteSettings(definition.site, publicFiles, snapshot.files.has("site/style.css"))
    } catch (error) {
      if (!isDocsError(error)) throw error
      errors.push(error)
    }
    const { index, diagnostics } = buildSemanticIndex(documents, {
      digest,
      registry: definition.registry,
      entities: definition.entities,
      relations: definition.relations,
    })
    const { findings } = checkContracts(index, createSemanticReader(index), {
      config: definition.contracts,
      additionalContracts: definition.contractRules,
    })
    return result(
      documentationDiagnostics({
        findings,
        documents,
        providers: definition.providerReceipts,
        semantic: diagnostics,
        errors,
      }),
    )
  } catch (error) {
    if (!isDocsError(error)) throw error
    return result(documentationDiagnostics({ errors: [error] }))
  }
}
