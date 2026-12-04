import { createSemanticReader } from "@docs-sdk-dev/reader"
import {
  type Artifact,
  type Document,
  type ExampleVerificationSummary,
  type SemanticIndex,
} from "@docs-sdk-dev/core"

type Recorded = {
  status?: ExampleVerificationSummary["status"]
  checks?: { kind: string; status: ExampleVerificationSummary["checks"][number]["status"] }[]
  verification?: { software?: Record<string, string> }
} | null

/**
 * Read the verification a verifier recorded for each example an artifact shows, from the example entities of a
 * semantic index. Only variants that share the example's context count, so a page about one framework never shows
 * another framework's result.
 */
export function exampleVerificationReader(index: SemanticIndex) {
  const facts = createSemanticReader(index)
  return (artifact: Artifact) => {
    const found: Record<string, ExampleVerificationSummary[]> = {}
    for (const example of [
      ...(artifact.example ? [artifact.example] : []),
      ...(artifact.embeddedExamples ?? []),
    ]) {
      const entity = facts.entity("example:" + example.id)
      if (!entity) continue
      const context: Record<string, string> = example.context ?? {}
      const summaries = entity.variants.flatMap((variant): ExampleVerificationSummary[] => {
        const data = variant.data as Recorded
        const shared = Object.entries(context).every(
          ([key, value]) => !(key in variant.context) || variant.context[key] === value,
        )
        if (!shared || !data?.status) return []
        return [
          {
            context: variant.context,
            status: data.status,
            checks: (data.checks ?? []).map(({ kind, status }) => ({ kind, status })),
            ...(data.verification?.software && { software: data.verification.software }),
          },
        ]
      })
      if (summaries.length) found[example.id] = summaries
    }
    return Object.keys(found).length ? found : undefined
  }
}

/**
 * Give each artifact that shows a verified example its `exampleVerifications`, so a host that renders compiled
 * documents, such as React, shows a theme's ExampleStatus without the semantic index. Other artifacts are unchanged.
 */
export function attachExampleVerifications(
  documents: Document[],
  index: SemanticIndex,
): Document[] {
  if (!index.entities.some((entity) => entity.id.startsWith("example:"))) return documents
  const read = exampleVerificationReader(index)
  return documents.map((document) => {
    let changed = false
    const sections = document.sections.map((section) => ({
      ...section,
      artifacts: section.artifacts.map((artifact) => {
        const exampleVerifications = read(artifact)
        if (!exampleVerifications) return artifact
        changed = true
        return { ...artifact, exampleVerifications }
      }),
    }))
    return changed ? { ...document, sections } : document
  })
}
