import { DocsError, type Provenance } from "./model.js"

/** Describe a rendered anchor using the domain vocabulary of its producer. */
export interface OutlineContribution {
  anchor: string
  kind: string
  text?: string
  reference?: string
  parent?: string
  /** Independent of headings. The index counts preceding rendered headings within the projection. */
  position?: { index: number; level: number }
}
export type ProjectedOutline = Omit<OutlineContribution, "position" | "anchor"> & {
  anchor?: string
  level?: number
}
export interface OutlineEntry extends Omit<OutlineContribution, "position"> {
  text: string
  level: number
  section: string
  provenance?: readonly Provenance[]
}
export interface OutlineView {
  mode?: "compact" | "full"
  include?: readonly string[]
  depth?: readonly [number, number]
}
export function defineOutline(view: OutlineView = {}) {
  if (view.mode !== undefined && view.mode !== "compact" && view.mode !== "full")
    throw new DocsError("DOCS_OUTLINE_INVALID", "Expected a compact or full outline view.")
  if (
    view.depth &&
    (!Array.isArray(view.depth) ||
      view.depth.length !== 2 ||
      !view.depth.every((value) => Number.isInteger(value) && value >= 1 && value <= 6) ||
      view.depth[0] > view.depth[1])
  )
    throw new DocsError(
      "DOCS_OUTLINE_DEPTH",
      "Outline depth must be an inclusive range between 1 and 6.",
    )
  return view
}
interface OutlineSource {
  headings?: readonly { id: string; text: string; depth: number }[]
  provenance?: readonly Provenance[]
  outline?: readonly OutlineContribution[]
}
export interface OutlineDocument {
  sections: readonly (OutlineSource & {
    id: string
    title?: string
    artifacts?: readonly OutlineSource[]
  })[]
}

/** Ordered anchor model shared by published and compiled documents. Filtering does not alter anchor identities. */
export function semanticOutline(document: OutlineDocument, view: OutlineView = {}): OutlineEntry[] {
  defineOutline(view)
  const entries: OutlineEntry[] = []
  // A hidden heading still closes the preceding heading hierarchy. Track its nearest visible ancestor.
  const visibleAncestor = new Map<string, string | undefined>()
  for (const section of document.sections) {
    const sources = section.artifacts ?? [section]
    const contributions = new Map<string, OutlineContribution>()
    for (const source of sources)
      for (const item of source.outline ?? []) {
        if (
          !item.kind ||
          contributions.has(item.anchor) ||
          (item.position && item.anchor === section.id)
        )
          throw new DocsError(
            "DOCS_OUTLINE_INVALID",
            "Invalid or duplicate outline contribution.",
            { section: section.id, field: item.anchor },
          )
        contributions.set(item.anchor, item)
      }
    const parents: { anchor: string; level: number }[] = []
    let shallowest = Infinity
    if (view.mode === "compact") {
      for (const source of sources)
        for (const heading of source.headings ?? [])
          shallowest = Math.min(shallowest, heading.depth)
    }
    function add(
      anchor: string,
      text: string,
      level: number,
      kind: string,
      provenance?: readonly Provenance[],
    ) {
      const item = contributions.get(anchor)
      contributions.delete(anchor)
      if (visibleAncestor.has(anchor))
        throw new DocsError("DOCS_OUTLINE_INVALID", "Duplicate outline anchor " + anchor, {
          section: section.id,
        })
      if (item?.parent !== undefined && !visibleAncestor.has(item.parent))
        throw new DocsError("DOCS_OUTLINE_INVALID", "Outline parent must name an earlier anchor.", {
          section: section.id,
          field: item.parent,
        })
      while (parents.length && parents.at(-1)!.level >= level) parents.pop()
      const ancestor = item?.parent ?? parents.at(-1)?.anchor
      const parent = ancestor && visibleAncestor.get(ancestor)
      parents.push({ anchor, level })
      const compact = view.mode === "compact" && kind === "heading" && level !== shallowest
      kind = item?.kind ?? kind
      const visible =
        !compact &&
        (!view.include || view.include.includes(kind)) &&
        (!view.depth || (level >= view.depth[0] && level <= view.depth[1]))
      visibleAncestor.set(anchor, visible ? anchor : parent)
      if (!visible) return
      const entry = {
        anchor,
        text: item?.text ?? text,
        kind,
        level,
        section: section.id,
        ...(parent && { parent }),
        ...(item?.reference && { reference: item.reference }),
        ...(provenance?.length && { provenance }),
      }
      entries.push(entry)
    }
    if (
      section.title ||
      (contributions.has(section.id) && !contributions.get(section.id)!.position)
    )
      add(
        section.id,
        section.title ?? section.id,
        2,
        "section",
        section.provenance ?? sources[0]?.provenance,
      )
    for (const source of sources) {
      const headings = source.headings ?? []
      const groups = new Map<number, OutlineContribution[]>()
      for (const item of source.outline ?? []) {
        const position = item.position
        if (!position) continue
        const { index, level } = position
        if (
          !item.text?.trim() ||
          !Number.isSafeInteger(index) ||
          index < 0 ||
          index > headings.length ||
          !Number.isSafeInteger(level) ||
          level < 1 ||
          level > 6
        )
          throw new DocsError("DOCS_OUTLINE_INVALID", "Invalid semantic outline position.", {
            section: section.id,
            field: item.anchor,
          })
        const group = groups.get(index) ?? []
        group.push(item)
        groups.set(index, group)
      }
      for (let index = 0; index <= headings.length; index++) {
        for (const item of groups.get(index) ?? [])
          add(item.anchor, item.text!, item.position!.level, item.kind, source.provenance)
        const heading = headings[index]
        if (heading) add(heading.id, heading.text, heading.depth, "heading", source.provenance)
      }
    }
    if (contributions.size)
      throw new DocsError(
        "DOCS_OUTLINE_INVALID",
        "Missing rendered anchors: " + [...contributions.keys()].join(", "),
        { section: section.id },
      )
  }
  return entries
}

export interface OutlineBranch {
  entry: OutlineEntry
  children: OutlineBranch[]
}

/** Group a selected outline by visible parent without needing the document or inspecting the DOM. */
export function outlineTree(entries: readonly OutlineEntry[]): OutlineBranch[] {
  const tree: OutlineBranch[] = []
  const branches = new Map<string, OutlineBranch>()
  for (const entry of entries) {
    const branch = { entry, children: [] }
    const parent = entry.parent ? branches.get(entry.parent) : undefined
    ;(parent?.children ?? tree).push(branch)
    branches.set(entry.anchor, branch)
  }
  return tree
}
