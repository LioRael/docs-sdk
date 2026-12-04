import { matchesEntityPin, type EntityRevisionPin } from "@docs-sdk-dev/reader"
import type { Document } from "./model.js"
import type { Context, EntityVariant, Resolution } from "./semantic.js"

type SourceReader = {
  resolve(
    id: string,
    context: Context,
  ): Resolution<EntityVariant> | Promise<Resolution<EntityVariant>>
}
export interface CoveragePage {
  route: string
  references?: Document["references"]
}

/** Audit the host-selected pages and independent source inventory in one edition. Also check references to removed facts. */
export async function auditReferenceCoverage(
  reader: SourceReader,
  subjects: Iterable<string>,
  pages: Iterable<CoveragePage>,
  context: Context = {},
) {
  const expected = new Set(subjects)
  const citations = new Map<string, { route: string; pin?: EntityRevisionPin }[]>()
  for (const page of pages)
    for (const reference of page.references ?? []) {
      const rows = citations.get(reference.object) ?? []
      rows.push({
        route: page.route,
        ...(reference.pin && { pin: reference.pin }),
      })
      citations.set(reference.object, rows)
    }
  const rows = []
  for (const subject of new Set([...expected, ...citations.keys()])) {
    const resolution = await reader.resolve(subject, context)
    const pages = citations.get(subject) ?? []
    const base = { subject, expected: expected.has(subject) }
    if (resolution.status !== "exact") {
      rows.push({ ...base, status: resolution.status, resolution, citations: pages })
      continue
    }
    const { variantId, revision, provenance } = resolution.value
    rows.push({
      ...base,
      status: pages.length ? ("documented" as const) : ("missing" as const),
      variantId,
      revision,
      provenance,
      citations: pages.map((page) => ({
        ...page,
        status:
          page.pin === undefined
            ? ("unpinned" as const)
            : matchesEntityPin(page.pin, resolution.value)
              ? ("current" as const)
              : ("stale" as const),
      })),
    })
  }
  return rows
}
