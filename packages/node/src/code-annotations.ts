import type { Artifact, CodeAnnotations, CodeAnnotator, Document } from "@docs-sdk-dev/core"

const twoslashBlock =
  /<pre data-docs-twoslash=""><code class="language-([\w#+.-]+)">([^<]*)<\/code><\/pre>/g

const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }
const decode = (html: string) =>
  html.replace(
    /&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi,
    (_, hex: string, decimal: string, name: string) =>
      hex
        ? String.fromCodePoint(parseInt(hex, 16))
        : decimal
          ? String.fromCodePoint(Number(decimal))
          : named[name.toLowerCase()]!,
  )

function annotateArtifact(artifact: Artifact, annotate: CodeAnnotator): Artifact {
  if (!artifact.html.includes("<pre data-docs-twoslash")) return artifact
  const annotations: Record<number, CodeAnnotations> = {}
  for (const match of artifact.html.matchAll(twoslashBlock)) {
    const result = annotate({
      code: decode(match[2]!).replace(/\n$/, ""),
      language: match[1]!,
      meta: "twoslash",
      ...(artifact.provenance[0]?.source && { source: artifact.provenance[0].source }),
    })
    if (result)
      annotations[match.index] = {
        code: result.code.replace(/\n$/, ""),
        hovers: result.hovers,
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
