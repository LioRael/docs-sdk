import {
  createDocumentationInsights,
  insightMetrics,
  type InsightCatalog,
  type InsightSnapshot,
} from "@docs-sdk-dev/core/insights"
import type { Manifest } from "@docs-sdk-dev/reader"

const limit = 16 * 1024
const response = (status: number) =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } })

/**
 * Mount only on the host's protected ingestion route. Supply a server-verified
 * public manifest and a host policy for authorization, origin and rate limits.
 * Keep reporting private. Process-local counters reset when this instance stops.
 */
export function createInsightReceiver(
  manifest: Manifest,
  catalog: InsightCatalog,
  authorize: (request: Request) => Promise<boolean>,
) {
  const counters = createDocumentationInsights(manifest, catalog)
  return {
    async receive(request: Request) {
      if (request.method !== "POST") return response(405)
      if (!(await authorize(request))) return response(403)
      if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json")
        return response(415)
      const body = request.body?.getReader()
      if (!body) return response(400)
      try {
        const buffer = new Uint8Array(limit)
        let offset = 0
        while (true) {
          const { value, done } = await body.read()
          if (done) break
          if (value.length > limit - offset) {
            await body.cancel()
            return response(413)
          }
          buffer.set(value, offset)
          offset += value.length
        }
        const batch: unknown = JSON.parse(
          new TextDecoder("utf-8", { fatal: true }).decode(buffer.subarray(0, offset)),
        )
        if (!isBatch(batch)) return response(400)
        counters.merge(batch)
        return response(204)
      } catch {
        return response(400)
      } finally {
        body.releaseLock()
      }
    },
    report: counters.report,
    drain: counters.drain,
  }
}

// The SDK checks the revision, allowed metrics, public targets and integer bounds.
// Reject unrelated fields before ingestion, even though merge never copies them.
function isBatch(value: unknown): value is InsightSnapshot {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  if (
    Object.keys(value).some(
      (field) => !["schemaVersion", "buildRevision", "counts"].includes(field),
    )
  )
    return false
  if (!("schemaVersion" in value) || value.schemaVersion !== 1) return false
  if (!("buildRevision" in value) || typeof value.buildRevision !== "string") return false
  if (!("counts" in value) || !Array.isArray(value.counts)) return false
  return value.counts.every(
    (row: unknown) =>
      row &&
      typeof row === "object" &&
      !Array.isArray(row) &&
      "metric" in row &&
      insightMetrics.some((metric) => row.metric === metric) &&
      "count" in row &&
      typeof row.count === "number" &&
      (!("target" in row) || typeof row.target === "string") &&
      Object.keys(row).every((field) => ["metric", "target", "count"].includes(field)),
  )
}
