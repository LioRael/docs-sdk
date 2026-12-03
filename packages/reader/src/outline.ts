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
  /** A view may group an entry without changing its parent or anchor. */
  group?: string
  provenance?: readonly Provenance[]
}
/** Serializable policy for a selected view. */
export interface OutlineView {
  mode?: "compact" | "full"
  include?: readonly string[]
  exclude?: readonly string[]
  depth?: readonly [number, number]
  groupBy?: "kind" | "section"
  sort?: "document" | "title"
}

/** An authoring definition. Discovery supplies the name when omitted. */
export interface OutlineDefinition extends OutlineView {
  id?: string
}

/** null clears inherited policies and restores the host's default view. */
export type OutlineSetting = string | OutlineView | null

export function validateOutlineSetting(setting: unknown): setting is OutlineSetting {
  if (setting === null) return true
  if (typeof setting === "string") return /^[a-zA-Z0-9][a-zA-Z0-9_./-]*$/.test(setting)
  if (!setting || typeof setting !== "object" || Array.isArray(setting)) return false
  if (
    Object.keys(setting).some(
      (key) => !["mode", "include", "exclude", "depth", "groupBy", "sort"].includes(key),
    )
  )
    return false
  defineOutline(setting)
  return true
}

/** Additional organization for an in-memory view. Callbacks receive canonical entries. */
export interface OutlineProjection extends OutlineDefinition {
  filter?: (entry: Readonly<OutlineEntry>) => boolean
  group?: (entry: Readonly<OutlineEntry>) => string | undefined
  compare?: (left: Readonly<OutlineEntry>, right: Readonly<OutlineEntry>) => number
}

export const outlineViews = {
  compact: { mode: "compact" },
  full: { mode: "full" },
} as const satisfies Record<string, OutlineView>

export function defineOutline(
  view: OutlineDefinition & { id: string },
): OutlineDefinition & { id: string }
export function defineOutline(view?: OutlineProjection): OutlineProjection
export function defineOutline(view: OutlineProjection = {}): OutlineProjection {
  for (const kinds of [view.include, view.exclude])
    if (
      kinds !== undefined &&
      (!Array.isArray(kinds) || kinds.some((kind) => typeof kind !== "string" || !kind.trim()))
    )
      throw new DocsError("DOCS_OUTLINE_INVALID", "Specify outline kinds as a list of names.")
  if (view.groupBy !== undefined && view.groupBy !== "kind" && view.groupBy !== "section")
    throw new DocsError("DOCS_OUTLINE_INVALID", "Expected an outline group of kind or section.")
  if (view.sort !== undefined && view.sort !== "title" && view.sort !== "document")
    throw new DocsError("DOCS_OUTLINE_INVALID", "Expected document or title outline order.")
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
  outlineView?: OutlineView | null
  sections: readonly (OutlineSource & {
    id: string
    title?: string
    artifacts?: readonly OutlineSource[]
  })[]
}

/** Canonical ordering and parentage are independent of any view. */
function outlineModel(document: OutlineDocument, compact: boolean) {
  const entries: OutlineEntry[] = []
  const anchors = new Set<string>()
  const headingLevels = new Map<string, number>()
  const topHeadings = new Map<string, number>()
  const anchoredBlocks = new Set<string>()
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
    function add(
      anchor: string,
      text: string,
      level: number,
      kind: string,
      provenance?: readonly Provenance[],
    ) {
      const item = contributions.get(anchor)
      contributions.delete(anchor)
      if (anchors.has(anchor))
        throw new DocsError("DOCS_OUTLINE_INVALID", "Duplicate outline anchor " + anchor, {
          section: section.id,
        })
      if (item?.parent !== undefined && !anchors.has(item.parent))
        throw new DocsError("DOCS_OUTLINE_INVALID", "Outline parent must name an earlier anchor.", {
          section: section.id,
          field: item.parent,
        })
      while (parents.length && parents.at(-1)!.level >= level) parents.pop()
      const ancestor = item?.parent ?? parents.at(-1)?.anchor
      // The section is a semantic container even if its first heading is also level 2.
      const parent =
        ancestor ?? (kind !== "section" && anchors.has(section.id) ? section.id : undefined)
      parents.push({ anchor, level })
      if (compact && !item?.position && kind === "heading") {
        headingLevels.set(anchor, level)
        topHeadings.set(section.id, Math.min(topHeadings.get(section.id) ?? Infinity, level))
      } else if (compact && item?.position) anchoredBlocks.add(section.id)
      kind = item?.kind ?? kind
      anchors.add(anchor)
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
  return { entries, headingLevels, topHeadings, anchoredBlocks }
}

/** Select entries from the canonical outline. A hidden parent promotes its children. */
export function semanticOutline(
  document: OutlineDocument,
  view: OutlineProjection = outlineViews.full,
): OutlineEntry[] {
  defineOutline(view)
  const { entries, headingLevels, topHeadings, anchoredBlocks } = outlineModel(
    document,
    view.mode === "compact",
  )
  if (
    view.mode !== "compact" &&
    !view.include &&
    !view.exclude &&
    !view.depth &&
    !view.filter &&
    !view.groupBy &&
    !view.group &&
    !view.compare &&
    view.sort !== "title"
  )
    return entries
  const excluded =
    view.exclude ??
    (view.mode === "compact" && !view.include ? ["api-parameter", "api-response"] : undefined)
  const retained = new Map<string, string | undefined>()
  const visible: OutlineEntry[] = []
  for (const entry of entries) {
    const heading = headingLevels.get(entry.anchor)
    const parent = entry.parent === undefined ? undefined : retained.get(entry.parent)
    if (
      (view.mode === "compact" &&
        heading !== undefined &&
        heading !== topHeadings.get(entry.section)) ||
      (view.include && !view.include.includes(entry.kind)) ||
      excluded?.includes(entry.kind) ||
      (view.depth && (entry.level < view.depth[0] || entry.level > view.depth[1])) ||
      (view.filter && !view.filter(entry))
    ) {
      retained.set(entry.anchor, parent)
      continue
    }
    const group = view.group?.(entry) ?? (view.groupBy && entry[view.groupBy])
    const { parent: _parent, ...fields } = entry
    const compactParent =
      view.mode === "compact" && heading !== undefined && !anchoredBlocks.has(entry.section)
        ? retained.get(entry.section)
        : parent
    retained.set(entry.anchor, entry.anchor)
    visible.push({
      ...fields,
      ...(compactParent && { parent: compactParent }),
      ...(group && { group }),
    })
  }
  const compare =
    view.compare ??
    (view.sort === "title"
      ? (left: OutlineEntry, right: OutlineEntry) => left.text.localeCompare(right.text, "en")
      : undefined)
  if (!compare) return visible
  const sorted: OutlineEntry[] = []
  function visit(branches: OutlineBranch[]) {
    branches.sort((left, right) => compare!(left.entry, right.entry))
    for (const branch of branches) {
      sorted.push(branch.entry)
      visit(branch.children)
    }
  }
  visit(outlineTree(visible))
  return sorted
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
