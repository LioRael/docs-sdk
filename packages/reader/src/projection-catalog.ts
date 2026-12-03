import type { CodeSearchPolicy } from "./publication.js"

export interface PublicationProjection {
  target: "web" | "markdown" | "semantic" | "search"
  entityTypes: "indexed" | readonly ("document" | "section")[]
  relations: "content-links" | "indexed" | "omitted"
  context: "document-edition" | "entity-variant" | "section-edition"
  requiredManifestFields: readonly ("documents" | "semantic" | "search")[]
  sourceEvidence: "manifest-provenance" | "semantic-provenance" | "source-paths"
  recordsDocumentLosses?: true
  codeBlocks?: CodeSearchPolicy
}
export interface PublicationProjectionCatalog {
  schemaVersion: 1
  deliveries?: readonly {
    id: string
    version: string
    requires?: readonly PublicationProjection["target"][]
    files: readonly string[]
  }[]
  targets: readonly PublicationProjection[]
}

/** Delivery contracts for the standard static publisher. */
export function createPublicationProjectionCatalog(
  codeBlocks: CodeSearchPolicy = "exclude",
): PublicationProjectionCatalog {
  const document = {
    entityTypes: ["document", "section"],
    relations: "content-links",
    context: "document-edition",
    requiredManifestFields: ["documents"],
    sourceEvidence: "manifest-provenance",
    recordsDocumentLosses: true,
  } as const
  return {
    schemaVersion: 1,
    targets: [
      { target: "web", ...document },
      { target: "markdown", ...document },
      {
        target: "semantic",
        entityTypes: "indexed",
        relations: "indexed",
        context: "entity-variant",
        requiredManifestFields: ["semantic"],
        sourceEvidence: "semantic-provenance",
      },
      {
        target: "search",
        entityTypes: ["section"],
        relations: "omitted",
        context: "section-edition",
        requiredManifestFields: ["search"],
        sourceEvidence: "source-paths",
        codeBlocks,
      },
    ],
  }
}
