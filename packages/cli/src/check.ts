import { buildSemanticIndex, DocsError } from "@docs-sdk-dev/core"
import { analyzeImpact, buildSourceIndex, checkContracts, createSemanticReader } from "@docs-sdk-dev/core/reader"
import { impact } from "./impact.js"
import { capture, digest, loadProject, project } from "./project.js"

/**
 * Check documentation contracts against the current project, without building the site. With `changed`, only the
 * entities that changed files reach are checked: those the last build knew (from its impact report) and those the
 * current sources define (so a newly added prop is included). A conservative impact report widens the check to
 * everything rather than guessing.
 */
export async function check(root: string, options: { changed?: boolean } = {}) {
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  const { index, diagnostics } = buildSemanticIndex(documents, { digest })
  if (diagnostics.length) throw new DocsError(diagnostics[0]!.code, diagnostics[0]!.message, { source: diagnostics[0]!.source })
  const reader = createSemanticReader(index)

  let only: Set<string> | undefined
  let scope: { mode: "all" | "changed"; reason?: string; changes?: number; entities?: number } = { mode: "all" }
  if (options.changed) {
    const previous = await impact(root)
    if (previous.coverage !== "complete") scope = { mode: "all", reason: "Impact coverage is conservative, so every entity is checked." }
    else if (previous.mode === "semantic") {
      // The semantic diff already compares the current sources with the build, including facts that are new.
      only = new Set([...previous.documents.map(document => document.variant),
        ...Object.values(previous.entities).flat().map(entity => entity.variant)])
      scope = { mode: "changed", changes: previous.changes.length, entities: only.size }
    } else {
      const current = await analyzeImpact({ changes: previous.changes, sources: buildSourceIndex(index), semantic: reader })
      only = new Set([previous, current].flatMap(report => [...report.documents.map(document => document.variant),
        ...Object.values(report.entities).flat()]))
      scope = { mode: "changed", changes: previous.changes.length, entities: only.size }
    }
  }
  if (only) {
    // A source edition's change makes its translations stale, though their own files did not change.
    for (const entity of index.entities) if (entity.type === "document" && entity.variants.some(variant => only!.has(variant.variantId)))
      for (const variant of entity.variants) if ((variant.data as { translation?: unknown }).translation) only.add(variant.variantId)
    scope.entities = only.size
  }
  return { scope, ...checkContracts(index, reader, { config: definition.contracts, only }) }
}
