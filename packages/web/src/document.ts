import type { Provenance } from "@docs-sdk-dev/core"
import { editSource } from "@docs-sdk-dev/core/reader"

export interface DocumentDetails {
  title: string
  description?: string
  meta?: Record<string, unknown>
  provenance: readonly Provenance[]
  sections: readonly {
    id: string
    title?: string
    provenance?: readonly Provenance[]
    artifacts?: readonly { provenance: readonly Provenance[] }[]
  }[]
}

export function documentSection<D extends DocumentDetails>(
  document: D,
  id: string,
): D["sections"][number] | undefined {
  return document.sections.find((section) => section.id === id)
}

export function documentSources(document: DocumentDetails, section?: string) {
  if (section === undefined) return document.provenance
  const selected = documentSection(document, section)
  return (
    selected?.provenance ?? selected?.artifacts?.flatMap((artifact) => artifact.provenance) ?? []
  )
}

export function sourceLabel({ source, range }: Provenance) {
  if (!range) return source
  return source + ":" + range.start + (range.end === range.start ? "" : "–" + range.end)
}

export function documentUpdated<D extends DocumentDetails>(
  document: D,
  when?: (document: D) => Date | string | undefined,
) {
  const raw = when ? when(document) : document.meta?.updatedAt
  const date = raw instanceof Date ? raw : typeof raw === "string" ? new Date(raw) : undefined
  return date && Number.isFinite(date.valueOf()) ? date : undefined
}

export function documentEditHref<D extends DocumentDetails>(
  document: D,
  href: (source: string, document: D) => string | undefined,
) {
  const source = editSource(document)
  return source ? href(source, document) : undefined
}

export function metadataLabel(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value)
}
