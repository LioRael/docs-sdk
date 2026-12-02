import { DocsError, type Provenance } from "./model.js"

/** Describe an existing section or heading anchor using the domain vocabulary of its producer. */
export interface OutlineContribution { anchor: string; kind: string; text?: string; reference?: string }
export interface OutlineEntry extends OutlineContribution {
  text: string
  level: number
  section: string
  parent?: string
  provenance?: readonly Provenance[]
}
export interface OutlineView { include?: readonly string[]; depth?: readonly [number, number] }
export function defineOutline(view: OutlineView = {}) {
  if (view.depth && (!view.depth.every(value => Number.isInteger(value) && value >= 1 && value <= 6) || view.depth[0] > view.depth[1]))
    throw new DocsError("DOCS_OUTLINE_DEPTH", "Outline depth must be an inclusive range between 1 and 6.")
  return view
}
interface OutlineSource {
  headings?: readonly { id: string; text: string; depth: number }[]
  provenance?: readonly Provenance[]
  outline?: readonly OutlineContribution[]
}
export interface OutlineDocument {
  sections: readonly (OutlineSource & { id: string; title?: string; artifacts?: readonly OutlineSource[] })[]
}

/** Ordered anchor model shared by published and compiled documents. Filtering does not alter anchor identities. */
export function semanticOutline(document: OutlineDocument, view: OutlineView = {}): OutlineEntry[] {
  defineOutline(view)
  const entries: OutlineEntry[] = []
  const used = new Set<string>()
  for (const section of document.sections) {
    const sources = section.artifacts ?? [section]
    const contributions = new Map<string, OutlineContribution>()
    for (const source of sources) for (const item of source.outline ?? []) {
      if (!item.kind || contributions.has(item.anchor)) throw new DocsError("DOCS_OUTLINE_INVALID", "Invalid or duplicate outline contribution.", { section: section.id, field: item.anchor })
      contributions.set(item.anchor, item)
    }
    const parents: OutlineEntry[] = []
    function add(anchor: string, text: string, level: number, kind: string, provenance?: readonly Provenance[]) {
      const item = contributions.get(anchor)
      contributions.delete(anchor)
      if (used.has(anchor)) throw new DocsError("DOCS_OUTLINE_INVALID", "Duplicate outline anchor " + anchor, { section: section.id })
      used.add(anchor)
      kind = item?.kind ?? kind
      if (view.include && !view.include.includes(kind) || view.depth && (level < view.depth[0] || level > view.depth[1])) return
      while (parents.length && parents.at(-1)!.level >= level) parents.pop()
      const parent = parents.at(-1)?.anchor
      const entry = { anchor, text: item?.text ?? text, kind, level, section: section.id, ...(parent && { parent }),
        ...(item?.reference && { reference: item.reference }), ...(provenance?.length && { provenance }) }
      entries.push(entry)
      parents.push(entry)
    }
    if (section.title || contributions.has(section.id)) add(section.id, section.title ?? section.id, 2, "section", section.provenance ?? sources[0]?.provenance)
    for (const source of sources) for (const heading of source.headings ?? []) add(heading.id, heading.text, heading.depth, "heading", source.provenance)
    if (contributions.size) throw new DocsError("DOCS_OUTLINE_INVALID", "Missing rendered anchors: " + [...contributions.keys()].join(", "), { section: section.id })
  }
  return entries
}
