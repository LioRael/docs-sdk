import type { Artifact, CodeAnnotations, CodeAnnotator, Document } from "@docs-sdk-dev/core"

import { projectedCodeBlocks } from "./html-code-blocks.js"

function annotateArtifact(artifact: Artifact, annotate: CodeAnnotator): Artifact {
  if (!artifact.html.includes("<pre data-docs-twoslash")) return artifact
  const annotations: Record<number, CodeAnnotations> = {}
  for (const block of projectedCodeBlocks(artifact.html)) {
    if (!block.twoslash || !block.language) continue
    const result = annotate({
      code: block.code.replace(/\n$/, ""),
      language: block.language,
      meta: "twoslash",
      ...(artifact.provenance[0]?.source && { source: artifact.provenance[0].source }),
    })
    if (result)
      annotations[block.start] = {
        code: result.code.replace(/\n$/, ""),
        hovers: result.hovers,
        ...(result.notes?.length && { notes: result.notes }),
        queries: result.queries,
        errors: result.errors,
      }
  }
  return Object.keys(annotations).length ? { ...artifact, codeAnnotations: annotations } : artifact
}

/**
 * Annotate the `twoslash` code blocks of compiled documents, so a host renders their types without a compiler.
 * Each artifact keeps its HTML and gains `codeAnnotations`, keyed by the offset of each block's `<pre>`.
 */
export function annotateDocuments(documents: Document[], annotate: CodeAnnotator): Document[] {
  return documents.map((document) =>
    document.sections.some((section) =>
      section.artifacts.some((artifact) => artifact.html.includes("<pre data-docs-twoslash")),
    )
      ? {
          ...document,
          sections: document.sections.map((section) => ({
            ...section,
            artifacts: section.artifacts.map((artifact) => annotateArtifact(artifact, annotate)),
          })),
        }
      : document,
  )
}
