import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { digest } from "./digest.js"

export interface SourceReview {
  file: string
  snapshot?: string
  sourceRevision: string | null
  candidateRevision: string
  review: string
}

export interface SourceReviewExpectation {
  candidateRevision: string
  expectedSnapshot?: string
  review?: string
}

export function sourceReviewId(
  file: string,
  sourceRevision: string | null,
  candidateRevision: string,
  snapshot?: string,
) {
  return digest(
    canonicalJson([
      "source-edit",
      file,
      snapshot ?? sourceRevision ?? digest(""),
      sourceRevision,
      candidateRevision,
    ]),
  )
}

export function sourceReview(
  file: string,
  before: string,
  candidate: string,
  snapshot: string,
): SourceReview & { sourceRevision: string; snapshot: string }
export function sourceReview(
  file: string,
  before: string,
  candidate: string,
  snapshot?: string,
): SourceReview & { sourceRevision: string }
export function sourceReview(
  file: string,
  before: string | null,
  candidate: string,
  snapshot?: string,
): SourceReview
export function sourceReview(
  file: string,
  before: string | null,
  candidate: string,
  snapshot?: string,
): SourceReview {
  const sourceRevision = before === null ? null : digest(before)
  const candidateRevision = digest(candidate)
  return {
    file,
    snapshot,
    sourceRevision,
    candidateRevision,
    review: sourceReviewId(file, sourceRevision, candidateRevision, snapshot),
  }
}

/** Authoring commands may confirm a completed write even after unrelated inputs have changed. */
export function checkSourceReview(
  candidate: SourceReview,
  expected: SourceReviewExpectation,
  messages?: { conflict?: string; stale?: string },
) {
  if (candidate.candidateRevision !== expected.candidateRevision)
    throw new DocsError(
      "DOCS_WRITE_CONFLICT",
      messages?.conflict ?? "Candidate bytes differ from the reviewed revision.",
      {
        source: candidate.file,
      },
    )
  if (candidate.sourceRevision === candidate.candidateRevision) return "already_current"
  if (expected.expectedSnapshot !== undefined && candidate.snapshot !== expected.expectedSnapshot)
    throw new DocsError(
      "DOCS_PLAN_STALE",
      messages?.stale ?? "Project inputs changed after review.",
      {
        source: candidate.file,
      },
    )
  if (expected.review !== undefined && candidate.review !== expected.review)
    throw new DocsError("DOCS_WRITE_CONFLICT", "The review does not match the candidate.", {
      source: candidate.file,
    })
  return "ready"
}
