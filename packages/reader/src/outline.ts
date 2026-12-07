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
  compact: { mode: "compact", exclude: ["api-parameter", "api-response"] },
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
    view.depth !== undefined &&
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

const outlineContract = {
  contribution(
    item: OutlineContribution,
    existing: ReadonlyMap<string, OutlineContribution>,
    section: string,
  ) {
    if (!item.kind || existing.has(item.anchor) || (item.position && item.anchor === section))
      throw new DocsError("DOCS_OUTLINE_INVALID", "Invalid or duplicate outline contribution.", {
        section,
        field: item.anchor,
      })
  },
  entry(
    anchor: string,
    item: OutlineContribution | undefined,
    existing: ReadonlySet<string>,
    section: string,
  ) {
    if (existing.has(anchor))
      throw new DocsError("DOCS_OUTLINE_INVALID", "Duplicate outline anchor " + anchor, { section })
    if (item?.parent !== undefined && !existing.has(item.parent))
      throw new DocsError("DOCS_OUTLINE_INVALID", "Outline parent must name an earlier anchor.", {
        section,
        field: item.parent,
      })
  },
  position(item: OutlineContribution, headingCount: number, section: string) {
    const { index, level } = item.position!
    if (
      !item.text?.trim() ||
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index > headingCount ||
      !Number.isSafeInteger(level) ||
      level < 1 ||
      level > 6
    )
      throw new DocsError("DOCS_OUTLINE_INVALID", "Invalid semantic outline position.", {
        section,
        field: item.anchor,
      })
  },
  finish(remaining: ReadonlyMap<string, OutlineContribution>, section: string) {
    if (remaining.size)
      throw new DocsError(
        "DOCS_OUTLINE_INVALID",
        "Missing rendered anchors: " + [...remaining.keys()].join(", "),
        { section },
      )
  },
}

/** Canonical ordering and parentage are independent of any view. */
function outlineModel(
  document: OutlineDocument,
  compact: boolean,
  validate?: typeof outlineContract,
) {
  const entries: OutlineEntry[] = []
  const anchors = validate && new Set<string>()
  const deepHeadings = new Set<OutlineEntry>()
  for (const section of document.sections) {
    const sources = section.artifacts ?? [section]
    const contributions = new Map<string, OutlineContribution>()
    for (const source of sources)
      for (const item of source.outline ?? []) {
        validate?.contribution(item, contributions, section.id)
        contributions.set(item.anchor, item)
      }
    const parents: { anchor: string; level: number }[] = []
    const hasSection = section.title || contributions.has(section.id)
    const sectionHeadings: OutlineEntry[] = []
    let shallowest = 7
    function add(
      anchor: string,
      text: string,
      level: number,
      kind: string,
      provenance?: readonly Provenance[],
    ) {
      const item = contributions.get(anchor)
      contributions.delete(anchor)
      validate?.entry(anchor, item, anchors!, section.id)
      while (parents.length && parents.at(-1)!.level >= level) parents.pop()
      // The section is a semantic container even if its first heading is also level 2.
      const parent =
        item?.parent ??
        parents.at(-1)?.anchor ??
        (hasSection && anchor !== section.id ? section.id : undefined)
      parents.push({ anchor, level })
      anchors?.add(anchor)
      const entry: OutlineEntry = {
        anchor,
        text: item?.text ?? text,
        kind: item?.kind ?? kind,
        level,
        section: section.id,
      }
      if (parent) entry.parent = parent
      if (item?.reference) entry.reference = item.reference
      if (provenance?.length) entry.provenance = provenance
      if (compact && !item?.position && kind === "heading") {
        sectionHeadings.push(entry)
        shallowest = Math.min(shallowest, level)
      }
      entries.push(entry)
    }
    if (hasSection)
      add(
        section.id,
        section.title ?? section.id,
        2,
        "section",
        section.provenance ?? sources[0]?.provenance,
      )
    for (const source of sources) {
      const headings = source.headings ?? []
      const blocks = (source.outline ?? []).filter((item) => item.position)
      for (const item of blocks) validate?.position(item, headings.length, section.id)
      blocks.sort((left, right) => left.position!.index - right.position!.index)
      let next = 0
      for (let index = 0; index <= headings.length; index++) {
        while (blocks[next]?.position!.index === index) {
          const item = blocks[next++]!
          add(item.anchor, item.text!, item.position!.level, item.kind, source.provenance)
        }
        const heading = headings[index]
        if (heading) add(heading.id, heading.text, heading.depth, "heading", source.provenance)
      }
    }
    for (const heading of sectionHeadings) if (heading.level > shallowest) deepHeadings.add(heading)
    validate?.finish(contributions, section.id)
  }
  return { entries, deepHeadings }
}

/** Validate and select entries from the canonical outline. A hidden parent promotes its children. */
export function semanticOutline(
  document: OutlineDocument,
  view: OutlineProjection = outlineViews.full,
): OutlineEntry[] {
  return publishedOutline(document, defineOutline(view), outlineContract)
}

/** Apply the publication's outline policy to a document whose reading projection is already selected. */
export function selectPublishedOutline(
  document: OutlineDocument,
  policy: { outlineView?: OutlineView; outlineViews?: Readonly<Record<string, OutlineView>> },
  view?: OutlineProjection | string,
): OutlineEntry[] | null {
  if (typeof view === "string") {
    const named =
      view === "compact" || view === "full"
        ? outlineViews[view]
        : policy.outlineViews && Object.hasOwn(policy.outlineViews, view)
          ? policy.outlineViews[view]
          : undefined
    return named ? publishedOutline(document, named) : null
  }
  return publishedOutline(
    document,
    view ??
      (document.outlineView === undefined ? policy.outlineView : document.outlineView) ??
      undefined,
  )
}

/** Publications already passed the compiler's structural anchor checks. */
export function publishedOutline(
  document: OutlineDocument,
  view: OutlineProjection = outlineViews.full,
  validate?: typeof outlineContract,
): OutlineEntry[] {
  const { entries, deepHeadings } = outlineModel(document, view.mode === "compact", validate)
  if (view === outlineViews.full) return entries
  const retained = new Map<string | undefined, string | undefined>()
  const visible: OutlineEntry[] = []
  for (const entry of entries) {
    const parent = retained.get(entry.parent)
    if (
      deepHeadings.has(entry) ||
      (view.include && !view.include.includes(entry.kind)) ||
      view.exclude?.includes(entry.kind) ||
      (view.depth && (entry.level < view.depth[0] || entry.level > view.depth[1])) ||
      (view.filter && !view.filter(entry))
    ) {
      retained.set(entry.anchor, parent)
      continue
    }
    const group = view.group?.(entry) ?? (view.groupBy && entry[view.groupBy])
    retained.set(entry.anchor, entry.anchor)
    const selected = { ...entry }
    if (parent) selected.parent = parent
    else delete selected.parent
    if (group) selected.group = group
    visible.push(selected)
  }
  const compare =
    view.compare ??
    (view.sort === "title"
      ? (left: OutlineEntry, right: OutlineEntry) => left.text.localeCompare(right.text, "en")
      : undefined)
  if (!compare) return visible
  const order = (branches: OutlineBranch[]): OutlineEntry[] =>
    branches
      .sort((left, right) => compare(left.entry, right.entry))
      .flatMap(({ entry, children }) => [entry, ...order(children)])
  return order(outlineTree(visible))
}

export interface OutlineBranch {
  entry: OutlineEntry
  children: OutlineBranch[]
}

/** Group a selected outline by visible parent without needing the document or inspecting the DOM. */
export function outlineTree(entries: readonly OutlineEntry[]): OutlineBranch[] {
  const tree: OutlineBranch[] = []
  const branches = new Map<string | undefined, OutlineBranch>()
  for (const entry of entries) {
    const branch = { entry, children: [] }
    const parent = branches.get(entry.parent)
    ;(parent?.children ?? tree).push(branch)
    branches.set(entry.anchor, branch)
  }
  return tree
}
