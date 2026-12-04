import { canonicalJson, DocsError } from "@docs-sdk-dev/core"
import { reportDerivations, type DerivationReportOptions } from "@docs-sdk-dev/node"
import { digest } from "@docs-sdk-dev/node/internal/project"
import { chunkOffset } from "./read-chunk.js"

export async function derivationsPage(
  root: string,
  {
    limit = 25,
    cursor,
    expectedSnapshot,
    ...options
  }: DerivationReportOptions & { limit?: number; cursor?: string },
) {
  const { rows, ...report } = await reportDerivations(root, { ...options, expectedSnapshot })
  const reportRevision = digest(canonicalJson([options, report, rows]))
  const invalid = () =>
    new DocsError(
      "DOCS_DERIVATION_CURSOR",
      "Invalid or stale derivation cursor. Restart the report.",
      { field: "input.cursor" },
    )
  const offset = chunkOffset(cursor, reportRevision, invalid)
  if (offset > 0 && offset >= rows.length) throw invalid()
  const end = Math.min(rows.length, offset + limit)
  return {
    ...report,
    reportRevision,
    total: rows.length,
    rows: rows.slice(offset, end),
    ...(end < rows.length && { nextCursor: `${reportRevision}:${end}` }),
  }
}
