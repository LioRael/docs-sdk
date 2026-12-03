import type { Provenance } from "@docs-sdk-dev/core"
import { editSource, type Manifest } from "@docs-sdk-dev/core/reader"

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

export { documentAnchorId } from "./anchor-navigation.js"

type PortablePage = Manifest["documents"][number]

/** Place anchors in the portable text at the same offsets used by Reader excerpts. */
export function anchoredMarkdown(page: PortablePage, markdown: string, sectionId?: string) {
  const targets = new Map<number, string[]>()
  const add = (offset: number, anchor: string) => {
    if (!Number.isSafeInteger(offset) || offset < 0 || offset >= markdown.length) return
    const existing = targets.get(offset)
    if (existing) existing.push(anchor)
    else targets.set(offset, [anchor])
  }
  for (const section of page.sections) {
    if (sectionId !== undefined && section.id !== sectionId) continue
    const offset = sectionId === undefined ? section.documentOffset : 0
    if (offset === undefined) continue
    if (sectionId === undefined) add(offset, section.id)
    section.headingRanges?.forEach(([start], index) => {
      const heading = section.headings?.[index]
      if (heading) add(offset + start, heading.id)
    })
    for (const [anchor, [start]] of Object.entries(section.outlineRanges ?? {}))
      add(offset + start, anchor)
  }
  let last = 0
  const parts: { offset: number; text: string; anchors: readonly string[] }[] = []
  for (const [offset, anchors] of [...targets].sort(([a], [b]) => a - b)) {
    if (offset > last) parts.push({ offset: last, text: markdown.slice(last, offset), anchors: [] })
    parts.push({ offset, text: "", anchors })
    last = offset
  }
  if (last < markdown.length) parts.push({ offset: last, text: markdown.slice(last), anchors: [] })
  return parts
}

type OutlineEntry = import("@docs-sdk-dev/core/reader").OutlineEntry
type OutlineItem = import("@docs-sdk-dev/core/reader").OutlineItem

export type OutlineLayout =
  { entry: OutlineItem; children: OutlineLayout[] } | { group: string; children: OutlineLayout[] }

/** Group siblings within their semantic parent. Groups have labels and never introduce anchors. */
export function outlineLayout(entries: readonly (OutlineItem | OutlineEntry)[]): OutlineLayout[] {
  const tree: OutlineLayout[] = []
  const branches = new Map<string, OutlineLayout[]>()
  const groups = new Map<OutlineLayout[], Map<string, OutlineLayout[]>>()
  const compact: { level: number; children: OutlineLayout[] }[] = []
  for (const entry of entries) {
    let siblings = tree
    let group: string | undefined
    if ("kind" in entry) {
      if (entry.parent) siblings = branches.get(entry.parent) ?? tree
      group = entry.group
    } else {
      while (compact.length && compact.at(-1)!.level >= entry.level) compact.pop()
      siblings = compact.at(-1)?.children ?? tree
    }
    if (group) {
      let byName = groups.get(siblings)
      if (!byName) groups.set(siblings, (byName = new Map()))
      let children = byName.get(group)
      if (!children) {
        children = []
        byName.set(group, children)
        siblings.push({ group, children })
      }
      siblings = children
    }
    const children: OutlineLayout[] = []
    siblings.push({ entry, children })
    branches.set(entry.anchor, children)
    if (!("kind" in entry)) compact.push({ level: entry.level, children })
  }
  return tree
}
