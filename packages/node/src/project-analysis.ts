import { buildSemanticIndex, type DerivationOptions, type Document } from "@docs-sdk-dev/core"
import { readDerivationLock } from "./derivation-lock.js"
import { digest } from "./digest.js"
import type { ProjectDefinition } from "./load-config.js"
import type { Snapshot } from "./project-snapshot.js"

export function projectDerivationOptions(
  snapshot?: Snapshot,
  definition?: Pick<DerivationOptions, "dimensions" | "dimensionDeclarations" | "editions">,
): Omit<DerivationOptions, "filter"> {
  return {
    dimensions: definition?.dimensions,
    dimensionDeclarations: definition?.dimensionDeclarations,
    editions: definition?.editions,
    acknowledgements: snapshot && readDerivationLock(snapshot).acknowledgements,
  }
}

type SemanticInputs = Pick<ProjectDefinition, "registry" | "entities" | "relations"> &
  Pick<DerivationOptions, "dimensions" | "dimensionDeclarations" | "editions">

/** Index the captured analysis inputs for any host. Restricted or incomplete views omit derivation checks. */
export function analyzeProjectSemantics(
  documents: readonly Document[],
  definition: SemanticInputs,
  {
    snapshot,
    derivations = true,
    build = buildSemanticIndex,
  }: { snapshot?: Snapshot; derivations?: boolean; build?: typeof buildSemanticIndex } = {},
) {
  const { registry, entities, relations } = definition
  return build(documents, {
    digest,
    registry,
    entities,
    relations,
    ...(derivations && { derivations: projectDerivationOptions(snapshot, definition) }),
  })
}
