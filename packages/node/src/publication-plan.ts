import type { Document, SemanticIndex } from "@docs-sdk-dev/core"
import {
  planPublicationAccess,
  populateAccessPresentation,
  publicPublicationAccess,
} from "./access-publication.js"
import type { ProjectDefinition } from "./load-config.js"
import type { Snapshot } from "./project-snapshot.js"
import { publicationTargets } from "./publication-targets.js"

export const siteBasePath = (root?: string) =>
  root ? new URL(root).pathname.replace(/\/$/, "") : ""

/** Make the delivery decisions once from the complete project before any visibility filtering. */
export function planProjectPublication(
  snapshot: Snapshot,
  documents: readonly Document[],
  definition?: ProjectDefinition,
  publication = definition?.publication,
) {
  return {
    targets: publicationTargets(publication),
    access: definition && planPublicationAccess(definition, documents, snapshot),
  }
}

/** Resolve the public reading view using the analyzed content and its full navigation inputs. */
export function preparePublicPublicationView(
  plan: NonNullable<ReturnType<typeof planPublicationAccess>>,
  definition: ProjectDefinition,
  documents: readonly Document[],
  index: SemanticIndex,
  snapshot: Snapshot,
) {
  populateAccessPresentation(plan, definition, documents, index, snapshot)
  return publicPublicationAccess(plan, documents)
}
