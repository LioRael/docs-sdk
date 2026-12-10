import type { Artifact } from "./model.js"
import { projectedHeadings } from "./markdown-parser.js"

type Projection = Pick<Artifact, "headings" | "headingIndexes" | "markdown">
type Digest = (value: string) => string

export type ProjectionEvidence = {
  revision: string
  positions: { line: number; depth: number }[]
  exclude: string
  include?: string
}

/** Serialize parse evidence only beside its exact Markdown, never into a public document. */
export function captureProjectionEvidence(
  value: Projection,
  digest: Digest,
): ProjectionEvidence | undefined {
  const evidence = value.headings && projectedHeadings.get(value.headings)
  if (!evidence || evidence.text !== value.markdown + "\n") return
  return {
    revision: digest(value.markdown),
    positions: evidence.positions,
    exclude: evidence.words.exclude,
    ...(evidence.words.include !== evidence.words.exclude && { include: evidence.words.include }),
  }
}

export function restoreProjectionEvidence(value: Projection, saved: unknown, digest: Digest) {
  if (!saved || typeof saved !== "object" || !Array.isArray(value.headings)) return
  const { revision, positions, exclude, include } = saved as Partial<ProjectionEvidence>
  if (
    typeof exclude !== "string" ||
    (include !== undefined && typeof include !== "string") ||
    !Array.isArray(positions) ||
    positions.length !== (value.headingIndexes?.count ?? value.headings.length) ||
    revision !== digest(value.markdown)
  )
    return
  let maxLine = 0
  for (
    let offset = value.markdown.indexOf("\n");
    offset >= 0;
    offset = value.markdown.indexOf("\n", offset + 1)
  )
    maxLine++
  let previous = -1
  for (const position of positions) {
    if (
      position == null ||
      !Number.isSafeInteger(position.line) ||
      !Number.isSafeInteger(position.depth) ||
      position.line <= previous ||
      position.line > maxLine ||
      position.depth < 1 ||
      position.depth > 6
    )
      return
    previous = position.line
  }
  projectedHeadings.set(value.headings, {
    text: value.markdown + "\n",
    positions,
    words: { exclude, include: include ?? exclude },
  })
}
