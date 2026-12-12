import {
  bindFences,
  breakCodeLine,
  draftFenceText,
  fenceReplacement,
  insertCodeText,
  type FenceRegion,
  type FenceTarget,
} from "./fenced-code.ts"
import {
  blockHistory,
  blockInput,
  draftList,
  exitList,
  inlineInput,
  mountInlineHistory,
  listAttribute,
  listMarker,
  replaceBlock,
} from "./markdown-input.ts"
import { mountListInput, taskInput } from "./list-input.ts"
import { cjkPunctuation, convertPunctuation } from "./cjk-input.ts"
import { mountPairDeletion, pairedInput } from "./paired-input.ts"
import { mountSelectionScopes } from "./selection-scopes.ts"
import { mountDraftOutline } from "./draft-outline.ts"

// Framework-neutral browser adapter. The editable root owns native selection,
// history and composition; these spans only determine which source a draft may replace.
import {
  bindTables,
  changeTable,
  tableReplacement,
  navigateTable,
  restoreTable,
  tableCell,
  type TableRegion,
  type TableTarget,
  type TableAction,
} from "./table-input.ts"
import type { ImageTarget } from "./media-source.ts"

type Span = readonly [number, number]
export type FormatAction = "bold" | "italic" | "strikeThrough"
type InlineFormat = boolean | "mixed"
export type FormatState = Readonly<Partial<Record<FormatAction, InlineFormat>>>
type InlinePart = {
  value: string
  mark?: "strong" | "emphasis" | "delete" | "link" | "break" | "inlineCode"
  linkId?: string
}
type SourceInline = InlinePart & { raw: string; linkSuffix?: string }
type BoundLink = {
  id: string
  element: Element
  href: string
  source: SourceInline
}
type ProseTarget = {
  line: number
  range: Span
  blockRange: Span
  depth?: number
  quote?: boolean
  value: string
  inline?: SourceInline[]
}
type FieldTarget = { range: Span; value: string; syntax: "yaml" | "heading" | "list" }
export interface EditSource {
  file: string
  source: string
  revision: string
  prose: ProseTarget[]
  listItems?: (FieldTarget & { line: number })[]
  fences?: FenceTarget[]
  tables?: TableTarget[]
  images?: ImageTarget[]
  bodySections: string[]
  emptyBody?: boolean
  title?: FieldTarget
  description?: FieldTarget
}

type Block = {
  node: HTMLElement
  target: Omit<ProseTarget, "line">
  id: string
  links?: BoundLink[]
}
type ListRegion = {
  kind: "list"
  node: HTMLElement
  range: Span
  marker: string
  numbering?: { start: number; suffix: string }
  eol: string
  items: ReadonlyMap<string, FieldTarget>
  end?: Comment
}
type Region =
  | { kind: "body"; start: Comment; end: Comment; blocks: Block[] }
  | { kind: "field"; node: HTMLElement; target: FieldTarget }
  | ListRegion
  | FenceRegion
  | TableRegion

const atomMessage =
  "This selection crosses protected document content. Edit within the text or use Workbench."
const linkBoundaryMessage =
  "Edit inside the link text. Selections that cross a link cannot change its destination."
const markupMessage =
  "This change cannot be saved without changing unsupported Markdown or layout. Use Undo or Workbench."
const editableTag = /^(?:P|H[2-6]|BLOCKQUOTE)$/
const editorField = "data-docs-editor-field"
const editorBlock = "data-docs-editor-block"
const editorLink = "data-docs-editor-inline-link"
const editorHeadingLink = "data-docs-editor-heading-link"
const generatedHeadingLink =
  ":scope > a[data-docs-heading-anchor]:not([data-docs-heading-permalink])"

function dataText(value: string) {
  return value.replace(/\u00a0/g, " ").trim()
}

function literal(value: string) {
  return (
    value
      .replace(/[\\`*_[\]<>#{}|~]/g, "\\$&")
      .replace(/&(?=(?:[a-z][a-z\d]*|#(?:x[\da-f]+|\d+));)/gi, "\\&")
      // A pasted line of hyphens is text, not a thematic break.
      .replace(/^-(?=(?:[ \t]*-){2,}[ \t]*$)/, "\\-")
      .replace(/^(?:[+\-=]|\d+[.)])(?=\s|$)/, (marker) =>
        marker.length === 1 ? "\\" + marker : marker.slice(0, -1) + "\\" + marker.slice(-1),
      )
  )
}

function contains(range: Range, node: Node, offset: number) {
  return range.comparePoint(node, offset) === 0
}

function regionRange(doc: Document, region: Region) {
  const range = doc.createRange()
  if (region.kind !== "body") range.selectNodeContents(region.node)
  else {
    if (!region.start.isConnected || !region.end.isConnected) throw new Error(markupMessage)
    range.setStartAfter(region.start)
    range.setEndBefore(region.end)
  }
  return range
}

function matches(article: HTMLElement, key: "title" | "description", target: FieldTarget) {
  const selector = key === "title" ? "h1" : '.article-lead, [data-slot="docs-title"] .intro'
  const found = Array.from(article.querySelectorAll<HTMLElement>(selector)).filter(
    (node) =>
      !node.closest('header.hero, header.article-head:not([data-slot="docs-title"])') &&
      !node.children.length &&
      node.textContent === target.value,
  )
  return found.length === 1 ? found[0] : undefined
}

function readInline(
  node: Element,
  reading = false,
  heading = false,
  links?: ReadonlyMap<string, BoundLink>,
) {
  const parts: InlinePart[] = []
  function visit(parent: ParentNode, mark?: InlinePart["mark"]) {
    for (const child of parent.childNodes) {
      if (child.nodeType === 3) {
        const text = child.textContent ?? ""
        // The Markdown HTML renderer emits a formatting newline after <br>.
        const value =
          parent === node && parts.at(-1)?.mark === "break" && !mark
            ? text.replace(/^\r?\n/, "")
            : text
        if (!value) continue
        const previous = parts.at(-1)
        if (previous && previous.mark === mark) previous.value += value
        else parts.push({ value, mark })
        continue
      }
      if (!(child instanceof Element)) throw new Error(markupMessage)
      if (!reading && child.matches("br") && parent === node && child === node.lastChild) continue
      if (
        !heading &&
        !mark &&
        node.matches("p") &&
        child.parentNode === node &&
        child.matches("br") &&
        !child.attributes.length
      ) {
        parts.push({ value: "\n", mark: "break" })
        continue
      }
      if (!reading && child.matches("span[style]") && child.attributes.length === 1) {
        // Chromium sometimes adds an inline paint wrapper when two blocks join.
        visit(child, mark)
      } else if (!reading && heading && child.matches('a[href^="#"]') && !child.children.length) {
        visit(child, mark)
      } else if (
        !heading &&
        !mark &&
        child.matches("code") &&
        !child.attributes.length &&
        !child.children.length
      ) {
        parts.push({ value: child.textContent ?? "", mark: "inlineCode" })
      } else if (
        !heading &&
        !mark &&
        child.matches(reading ? "a[href]" : `a[${editorLink}]:not([href])`) &&
        !child.children.length
      ) {
        const id = child.getAttribute(editorLink) ?? undefined
        const bound = id ? links?.get(id) : undefined
        if (!reading && !bound) throw new Error(markupMessage)
        parts.push({ value: child.textContent ?? "", mark: "link", linkId: id })
      } else if (
        !heading &&
        !mark &&
        !child.attributes.length &&
        child.matches("strong, b, em, i, del, strike, s")
      ) {
        visit(
          child,
          child.matches("del, strike, s")
            ? "delete"
            : child.matches("strong, b")
              ? "strong"
              : "emphasis",
        )
      } else throw new Error(markupMessage)
    }
  }
  visit(node)
  return parts
}

function sameInline(a: readonly InlinePart[], b: readonly InlinePart[]) {
  return (
    a.length === b.length &&
    a.every((part, i) => part.value === b[i]?.value && part.mark === b[i]?.mark)
  )
}

function inlineBoundary(value: string | undefined, atEnd: boolean) {
  const character = Array.from(value ?? "").at(atEnd ? -1 : 0)
  if (!character || /\s/.test(character)) return "space"
  return /[\p{P}\p{S}]/u.test(character) ? "punctuation" : "word"
}

function writeCodeSpan(value: string, original?: SourceInline) {
  if (!value.trim() || /[\r\n]/.test(value)) throw new Error(markupMessage)
  if (original?.mark === "inlineCode" && original.value === value) return original.raw
  // Reuse the author's delimiter when possible. CommonMark removes one
  // surrounding space on both sides of a non-blank code span.
  let length = original?.raw.match(/^`+/)?.[0].length ?? 1
  for (const match of value.matchAll(/`+/g)) length = Math.max(length, match[0].length + 1)
  const fence = "`".repeat(length)
  const pad =
    value.startsWith("`") || value.endsWith("`") || (value.startsWith(" ") && value.endsWith(" "))
      ? " "
      : ""
  return fence + pad + value + pad + fence
}

function writeHeadingTitle(value: string) {
  // The leading H1 is page metadata. Its reader takes the raw label, so
  // escaping Markdown punctuation here would display literal backslashes.
  if (/[`\r\n]|#$/.test(value))
    throw new Error("Use a single line without backticks or a closing hash for the page title.")
  return value
}

function writePlainText(value: string, original: SourceInline | undefined, eol: string) {
  if (!value.includes("\n")) return literal(value)
  const previous = original?.value.split("\n")
  const raw = original?.raw.split(/\r?\n/)
  return value
    .split("\n")
    .map((line, i, lines) => {
      if (!original?.mark && raw && raw.length === previous?.length && previous[i] === line)
        return raw[i]
      // Keep the space before a following inline mark on the last line.
      return literal(i === lines.length - 1 ? line : line.trimEnd())
    })
    .join(eol)
}

function writeInline(
  parts: readonly InlinePart[],
  original: ProseTarget["inline"],
  links: ReadonlyMap<string, BoundLink>,
  eol: string,
) {
  return parts
    .map((part, index) => {
      if (part.mark === "break")
        return original?.[index]?.mark === "break" ? original[index].raw : "\\" + eol
      if (part.mark === "link") {
        const bound = part.linkId ? links.get(part.linkId) : undefined
        if (!bound?.source.linkSuffix || !part.value.trim()) throw new Error(markupMessage)
        if (part.value === bound.source.value) return bound.source.raw
        return "[" + literal(part.value) + bound.source.linkSuffix
      }
      const existing = original?.[index]
      if (part.mark === "inlineCode") {
        if (parts[index - 1]?.mark === "inlineCode") throw new Error(markupMessage)
        return writeCodeSpan(part.value, existing)
      }
      const left = inlineBoundary(parts[index - 1]?.value, true)
      const right = inlineBoundary(parts[index + 1]?.value, false)
      if (
        part.value === existing?.value &&
        part.mark === existing.mark &&
        (!part.mark ||
          (left === inlineBoundary(original?.[index - 1]?.value, true) &&
            right === inlineBoundary(original?.[index + 1]?.value, false)))
      )
        return existing.raw
      if (!part.mark) return writePlainText(part.value, existing, eol)
      // Spaces selected at the edge of a mark belong outside the Markdown
      // delimiters, otherwise the text comes back unstyled on the next render.
      const text = part.value.trim()
      if (!text) return part.value
      const marker = part.mark === "strong" ? "**" : part.mark === "delete" ? "~~" : "*"
      const before = part.value.slice(0, part.value.length - part.value.trimStart().length)
      const after = part.value.slice(part.value.trimEnd().length)
      const escaped = literal(text)
      // Do not silently turn a style into visible asterisks when punctuation
      // or touching marks make this delimiter sequence invalid or ambiguous.
      if (
        (!before &&
          (parts[index - 1]?.mark ||
            (left === "word" && inlineBoundary(escaped, false) === "punctuation"))) ||
        (!after &&
          (parts[index + 1]?.mark ||
            (right === "word" && inlineBoundary(escaped, true) === "punctuation")))
      )
        throw new Error(markupMessage)
      return before + marker + escaped + marker + after
    })
    .join("")
}

function bodyPlan(article: HTMLElement, source: EditSource) {
  const allowed = new Set(source.bodySections)
  const byStamp = new Map(
    source.prose.map((target) => [`${source.revision}:${target.line}`, target]),
  )
  // Preserve order across the existing heading/prose wrappers. Any opaque
  // peer ends an editable run, even when it has no visible text (e.g. an image).
  const ordered: (HTMLElement | null)[] = []
  for (const section of article.querySelectorAll<HTMLElement>(":scope > section[id]")) {
    if (!allowed.has(section.id)) {
      ordered.push(null)
      continue
    }
    for (const child of Array.from(section.children) as HTMLElement[]) {
      if (child.matches(".prose")) ordered.push(...(Array.from(child.children) as HTMLElement[]))
      else ordered.push(child)
    }
  }
  const matchesByNode = new Map<
    HTMLElement,
    { stamp: string; target: ProseTarget; links?: BoundLink[] }
  >()
  const counts = new Map<string, number>()
  for (const node of ordered) {
    if (!node || !editableTag.test(node.tagName)) continue
    const stamp = node.getAttribute("data-docs-editor-source")
    if (!stamp) continue
    counts.set(stamp, (counts.get(stamp) ?? 0) + 1)
    const target = byStamp.get(stamp)
    if (!target) continue
    const quote = node.matches("blockquote")
    if (quote !== !!target.quote) continue
    const headingLink = node.tagName.startsWith("H") && node.querySelector(generatedHeadingLink)
    const text = quote ? node.querySelector(":scope > p:only-child") : headingLink || node
    if (!text) continue
    const depth = node.tagName.startsWith("H") ? Number(node.tagName.slice(1)) : undefined
    if ((headingLink && node.children.length !== 1) || target.depth !== depth) continue
    try {
      if (
        !sameInline(
          readInline(text, true, depth !== undefined),
          target.inline ?? [{ value: target.value }],
        )
      )
        continue
    } catch {
      continue
    }
    const planned = target.inline?.filter((part) => part.mark === "link") ?? []
    const rendered = depth === undefined ? [...node.querySelectorAll("a[href]")] : []
    if (
      planned.length !== rendered.length ||
      rendered.some((element) => element.hasAttribute(editorLink))
    )
      continue
    const links = planned.map((source, i) => ({
      id: `${target.blockRange[0]}:${i}`,
      element: rendered[i]!,
      href: rendered[i]!.getAttribute("href")!,
      source,
    }))
    matchesByNode.set(node, { stamp, target, links })
  }
  const groups: Block[][] = []
  let current: Block[] | undefined
  for (const node of ordered) {
    const match = node && matchesByNode.get(node)
    const target = match && counts.get(match.stamp) === 1 ? match.target : undefined
    if (!node || !target) {
      current = undefined
      continue
    }
    const last = current?.at(-1)?.target.blockRange[1]
    if (
      last === undefined ||
      last > target.blockRange[0] ||
      !/^\s*$/.test(source.source.slice(last, target.blockRange[0]))
    ) {
      current = []
      groups.push(current)
    }
    current!.push({ node, target, id: String(target.blockRange[0]), links: match?.links })
  }
  return groups
}

// Chromium distributes inherited ink and font styles across inserted runs.
// Normalize only the detached draft. The live nodes own native history and
// the initial source binding still requires exact, unadorned Markdown tags.
function stripBrowserPaint(fragment: DocumentFragment) {
  for (const stop of fragment.querySelectorAll("span[data-docs-editor-stop]"))
    stop.replaceWith(...Array.from(stop.childNodes))
  for (const node of fragment.querySelectorAll("span, font, strong, b, em, i, del, code")) {
    node.removeAttribute("style")
    if (node.matches("font")) {
      node.removeAttribute("color")
      node.removeAttribute("face")
      node.removeAttribute("size")
    }
    if (!node.attributes.length && node.matches("span, font"))
      node.replaceWith(...Array.from(node.childNodes))
  }
}

function extractBlocks(
  fragment: DocumentFragment,
  links: ReadonlyMap<string, BoundLink>,
  source: EditSource,
) {
  const result: {
    id: string | null
    depth?: number
    structural?: boolean
    quote?: boolean
    value: string
    inline: InlinePart[]
  }[] = []
  function visit(parent: ParentNode) {
    for (const child of parent.childNodes) {
      if (child.nodeType === 8 || (child.nodeType === 3 && !child.textContent?.trim())) continue
      if (!(child instanceof Element)) throw new Error(markupMessage)
      if (child.matches("section, .prose, .article-title")) {
        visit(child)
        continue
      }
      if (
        child instanceof HTMLElement &&
        child.matches("pre[data-docs-editor-fence], hr[data-docs-editor-rule]")
      ) {
        const value = child.matches("pre")
          ? draftFenceText(child, source.source.includes("\r\n") ? "\r\n" : "\n")
          : child.getAttribute("data-docs-editor-rule")
        if (!value || (child.matches("hr") && !/^(?:---|___|\*\*\*)$/.test(value)))
          throw new Error(markupMessage)
        result.push({ id: child.getAttribute(editorBlock), structural: true, value, inline: [] })
        continue
      }
      if (child instanceof HTMLElement && child.hasAttribute(listAttribute)) {
        const marker = listMarker(child.getAttribute(listAttribute)!)
        if (!marker || child.localName !== marker.tag) throw new Error(markupMessage)
        const value = listItemsText(child, marker, source.source.includes("\r\n") ? "\r\n" : "\n")
        result.push({ id: child.getAttribute(editorBlock), structural: true, value, inline: [] })
        continue
      }
      if (!child.matches("p, h1, h2, h3, h4, h5, h6, div, blockquote"))
        throw new Error(markupMessage)
      const depth = child.tagName.startsWith("H") ? Number(child.tagName.slice(1)) : undefined
      const quote = child.matches("blockquote")
      const line = quote ? (child.querySelector(":scope > p:only-child") ?? child) : child
      const inline = readInline(line, false, depth !== undefined, links)
      for (const part of inline) part.value = part.value.replace(/\u00a0/g, " ")
      const trim = (part: InlinePart) => part.mark !== "link" && part.mark !== "inlineCode"
      while (inline.length && trim(inline[0]!) && !inline[0]!.value.trim()) inline.shift()
      while (inline.length && trim(inline.at(-1)!) && !inline.at(-1)!.value.trim()) inline.pop()
      if (inline.length) {
        if (trim(inline[0]!)) inline[0]!.value = inline[0]!.value.trimStart()
        if (trim(inline.at(-1)!)) inline.at(-1)!.value = inline.at(-1)!.value.trimEnd()
      }
      const value = inline.map((part) => part.value).join("")
      if (
        inline.some(
          (part) => (part.mark || depth) && part.mark !== "break" && /[\r\n]/.test(part.value),
        )
      )
        throw new Error(markupMessage)
      if (
        inline.some(
          (part, i) =>
            part.mark === "break" &&
            (inline[i - 1]?.mark ||
              !inline[i - 1]?.value.trim() ||
              inline[i + 1]?.mark ||
              !inline[i + 1]?.value.trim()),
        )
      )
        throw new Error(markupMessage)
      result.push({ id: child.getAttribute(editorBlock), depth, quote, value, inline })
    }
  }
  stripBrowserPaint(fragment)
  visit(fragment)
  return result
}

function bodyReplacement(
  source: EditSource,
  region: Extract<Region, { kind: "body" }>,
  range: Range,
) {
  const links = new Map(
    region.blocks.flatMap((block) => (block.links ?? []).map((link) => [link.id, link] as const)),
  )
  const blocks = extractBlocks(range.cloneContents(), links, source)
  const readLinks = blocks.flatMap((block) => block.inline.filter((part) => part.mark === "link"))
  if (
    readLinks.length !== links.size ||
    [...links.keys()].some((id, index) => readLinks[index]?.linkId !== id) ||
    readLinks.some((link) => !link.value.trim())
  )
    throw new Error(markupMessage)
  const title = region.blocks[0]?.target.depth === 1 ? region.blocks[0] : undefined
  if (title && (blocks[0]?.id !== title.id || blocks[0]?.depth !== 1 || !blocks[0]?.value))
    throw new Error("The document title must contain text.")
  if (blocks.some((block) => block.depth === 1 && block.id !== title?.id))
    throw new Error(markupMessage)
  const originals = new Map(
    region.blocks.map((block, index) => [block.id, { ...block.target, index }]),
  )
  const seen = new Map<string, number | undefined>()
  const eol = source.source.includes("\r\n") ? "\r\n" : "\n"
  const result: string[] = []
  let previous: ReturnType<typeof originals.get>
  for (const block of blocks) {
    if (!block.value) continue
    const authored = block.id ? originals.get(block.id) : undefined
    const duplicate = block.id !== null && seen.has(block.id)
    const original = duplicate ? undefined : authored
    // A native split clones the live tag, even if this block was a paragraph
    // on disk. Only the first fragment keeps the current heading level.
    const depth =
      block.id && duplicate && seen.get(block.id) === block.depth ? undefined : block.depth
    if (block.id && !duplicate) seen.set(block.id, block.depth)
    const compatible =
      !block.structural &&
      !!original?.quote === !!block.quote &&
      original?.depth === depth &&
      original
    const value = block.structural
      ? block.value
      : compatible && sameInline(block.inline, compatible.inline ?? [{ value: compatible.value }])
        ? source.source.slice(...compatible.range)
        : depth === 1
          ? writeHeadingTitle(block.value)
          : writeInline(block.inline, compatible ? compatible.inline : undefined, links, eol)
    const prefix = compatible
      ? source.source.slice(compatible.blockRange[0], compatible.range[0])
      : block.quote
        ? "> "
        : depth
          ? "#".repeat(depth) + " "
          : ""
    const suffix = compatible
      ? source.source.slice(compatible.range[1], compatible.blockRange[1])
      : ""
    if (result.length)
      result.push(
        previous && original && previous.index + 1 === original.index
          ? source.source.slice(previous.blockRange[1], original.blockRange[0])
          : eol + eol,
      )
    result.push(prefix + value + suffix)
    previous = original
  }
  return result.join("")
}

/** Join source ranges only for an authored Markdown H1 directly followed by mapped prose. */
function titleProseBlock(article: HTMLElement, source: EditSource, first: Block | undefined) {
  const target = source.title
  if (!target || target.syntax !== "heading" || source.description || !first) return
  const node = matches(article, "title", target)
  const titleWrapper = node?.parentElement
  const prose = first.node.parentElement
  const body = prose?.parentElement
  if (
    !node ||
    !titleWrapper?.matches(".article-title") ||
    titleWrapper.parentElement !== article ||
    titleWrapper.children.length !== 1 ||
    titleWrapper.nextElementSibling !== body ||
    !prose?.matches(".prose") ||
    body?.firstElementChild !== prose ||
    prose.firstElementChild !== first.node ||
    !body.matches("section#body")
  )
    return
  const [start, end] = target.range
  const lineStart = source.source.lastIndexOf("\n", start - 1) + 1
  const nextLine = source.source.indexOf("\n", end)
  if (nextLine < 0 || !/^# +$/.test(source.source.slice(lineStart, start))) return
  const lineEnd = source.source[nextLine - 1] === "\r" ? nextLine - 1 : nextLine
  if (!/^\s*$/.test(source.source.slice(lineEnd, first.target.blockRange[0]))) return
  return {
    node,
    id: String(lineStart),
    target: {
      range: target.range,
      blockRange: [lineStart, lineEnd],
      depth: 1,
      value: target.value,
    },
  } satisfies Block
}

/** Restrict native list structure to contiguous, plain, tight lists with proven numbering. */
function literalListRegion(
  source: string,
  list: HTMLElement,
  fields: ReadonlyMap<HTMLElement, FieldTarget>,
): ListRegion | undefined {
  if (!list.matches("ul, ol") || !list.children.length) return
  const ordered = list.matches("ol")
  const markerPattern = ordered ? /^\d{1,9}[.)] $/ : /^[-+*] $/
  const items = new Map<string, FieldTarget>()
  const eol = source.includes("\r\n") ? "\r\n" : "\n"
  let marker: string | undefined
  let numbering: ListRegion["numbering"]
  let uniform = true
  let first = -1
  let end = -1
  let rootCount = 0
  for (const child of list.querySelectorAll<HTMLElement>("li")) {
    const field = fields.get(child)
    const key = child.getAttribute("data-docs-editor-source")
    if (!field || !key || items.has(key)) return
    const start = source.lastIndexOf("\n", field.range[0] - 1) + 1
    const prefix = source.slice(start, field.range[0]).replace(/\[[ xX]\] $/, "")
    if (end >= 0 && source.slice(end, start) !== eol) return
    end = field.range[1]
    items.set(key, field)
    if (child.parentElement !== list) continue
    if (!markerPattern.test(prefix)) return
    if (first < 0) {
      first = start
      marker = prefix
      if (ordered) {
        const start = Number(prefix.slice(0, -2))
        const suffix = prefix.slice(-2)
        if (prefix === start + suffix) numbering = { start, suffix }
      }
    } else {
      if (marker !== prefix) uniform = false
      if (numbering && prefix !== numbering.start + rootCount + numbering.suffix)
        numbering = undefined
      if (!uniform && !numbering) return
    }
    rootCount++
  }
  if (!marker || first < 0) return
  const region: ListRegion = {
    kind: "list",
    node: list,
    range: [first, end],
    marker,
    ...(!uniform && numbering && { numbering }),
    eol,
    items,
  }
  // Only enable structural commands for lists we can already round-trip byte for byte.
  try {
    if (listReplacement(list, { source }, region) === source.slice(first, end)) return region
  } catch {
    return
  }
}

function listExitParagraphs(list: ListRegion) {
  if (!list.end?.isConnected || list.end.parentNode !== list.node.parentNode) return
  const paragraphs: HTMLElement[] = []
  let node = list.node.nextSibling
  for (; node && node !== list.end; node = node.nextSibling) {
    if (!(node instanceof HTMLElement) || node.attributes.length || !node.matches("div, p")) return
    paragraphs.push(node)
  }
  if (node === list.end) return paragraphs
}

function listExitProseFor(list: ListRegion, ranges: readonly (Range | StaticRange)[]) {
  if (!ranges.length) return
  const paragraphs = listExitParagraphs(list)
  if (!paragraphs?.length) return
  const owns = (node: Node) => paragraphs.some((paragraph) => paragraph.contains(node))
  if (ranges.every((range) => owns(range.startContainer) && owns(range.endContainer)))
    return paragraphs
}

function listItemsText(
  node: HTMLElement,
  list: Pick<ListRegion, "marker" | "numbering">,
  eol: string,
  originalLabel?: (key: string, value: string) => string | undefined,
) {
  if (
    !node.children.length ||
    Array.from(node.childNodes).some((child) => child.nodeType === 3 && child.textContent?.trim())
  )
    throw new Error(markupMessage)
  const seen = new Set<string>()
  const lines: string[] = []
  // Native indent may put the nested list inside the LI or next to it.
  function write(
    level: Element,
    indent: string,
    marker: string,
    numbering?: ListRegion["numbering"],
  ) {
    let index = 0
    let childIndent = ""
    function nested(child: Element) {
      if (!childIndent || !child.matches("ul,ol")) throw new Error(markupMessage)
      const ordered = child.matches("ol")
      write(
        child,
        childIndent,
        ordered ? "1. " : level.matches("ul") ? marker : "- ",
        ordered ? { start: 1, suffix: ". " } : undefined,
      )
    }
    for (const item of level.children) {
      if (!item.matches("li")) {
        nested(item)
        continue
      }
      const number = (numbering?.start ?? 0) + index++
      if (number > 999_999_999) throw new Error(markupMessage)
      const prefix = numbering ? number + numbering.suffix : marker
      const sublist = item.querySelector(":scope > :is(ul, ol):last-child")
      const box = item.querySelector<HTMLInputElement>(
        ':scope > input[type="checkbox"]:first-child',
      )
      let labelNode: Element = item
      if (sublist || box) {
        labelNode = item.cloneNode(false) as Element
        for (const child of item.childNodes)
          if (child !== box && child !== sublist) labelNode.append(child.cloneNode(true))
      }
      const parts = readInline(labelNode)
      if (parts.some((part) => part.mark)) throw new Error(markupMessage)
      const value = dataText(parts.map((part) => part.value).join(""))
      if (!value) throw new Error("Add text to the new list item before saving.")
      const key = item.getAttribute("data-docs-editor-source")
      const original = key && !seen.has(key) ? originalLabel?.(key, value) : undefined
      if (key) seen.add(key)
      const task = box ? (box.hasAttribute("checked") ? "[x] " : "[ ] ") : ""
      lines.push(indent + prefix + task + (original ?? literal(value)))
      childIndent = indent + " ".repeat(prefix.length)
      if (sublist) nested(sublist)
    }
  }
  write(node, "", list.marker, list.numbering)
  return lines.join(eol)
}

function listReplacement(
  article: HTMLElement,
  source: Pick<EditSource, "source">,
  list: ListRegion,
) {
  if (!article.contains(list.node)) throw new Error(markupMessage)
  const value = listItemsText(list.node, list, list.eol, (key, label) => {
    const field = list.items.get(key)
    return field?.value === label ? source.source.slice(...field.range) : undefined
  })
  if (!list.end || list.node.nextSibling === list.end) return value
  const paragraphs = listExitParagraphs(list)
  if (!paragraphs) throw new Error(markupMessage)
  const prose = paragraphs.flatMap((paragraph) => {
    const parts = readInline(paragraph)
    if (parts.some((part) => part.mark)) throw new Error(markupMessage)
    const text = dataText(parts.map((part) => part.value).join(""))
    return text ? [literal(text)] : []
  })
  return [value, ...prose].join(list.eol + list.eol)
}

export function mountDocumentSurface(
  article: HTMLElement,
  source: EditSource,
  options: {
    change(dirty: boolean): void
    notice(text: string): void
    busy(): boolean
    formatState?(state: FormatState): void
    mediaChanges?(): { span: Span; value: string }[]
  },
) {
  const doc = article.ownerDocument
  const bookmarks: Array<() => void> = []
  const wrappedQuotes = new Map<HTMLElement, HTMLParagraphElement>()
  const wrappedHeadings: Array<{ node: HTMLElement; anchor: HTMLAnchorElement }> = []
  const protectedNodes = new Set<Element>()
  const attributes = [
    "contenteditable",
    "data-docs-editor-surface",
    "role",
    "aria-multiline",
    "aria-label",
  ].map((name) => [name, article.getAttribute(name)] as const)
  const regions: Region[] = []
  const nodes = new Set<Element>()
  const bodyGroups = bodyPlan(article, source)
  // A page created from the sidebar only has a title. Give its empty body a
  // native insertion point, without adding placeholder text to the source.
  const emptyProse =
    source.emptyBody && source.bodySections.includes("body")
      ? article.querySelector<HTMLElement>(
          ":scope > section#body:only-of-type > .prose:only-child:empty",
        )
      : null
  const initial = emptyProse && doc.createElement("p")
  if (initial && emptyProse) {
    initial.append(doc.createElement("br"))
    emptyProse.append(initial)
    const at = source.source.length
    const range = [at, at] as const
    bodyGroups.push([
      { node: initial, id: String(at), target: { value: "", range, blockRange: range } },
    ])
  }
  const boundLinks = bodyGroups.flatMap((group) => group.flatMap((block) => block.links ?? []))
  const joinedTitle = initial ? undefined : titleProseBlock(article, source, bodyGroups[0]?.[0])
  if (joinedTitle) bodyGroups[0]!.unshift(joinedTitle)
  let title: HTMLElement | undefined = joinedTitle?.node
  for (const key of ["title", "description"] as const) {
    const target = source[key]
    if (!target || (key === "title" && joinedTitle)) continue
    const node = matches(article, key, target)
    if (!node) continue
    if (key === "title") title = node
    node.setAttribute(editorField, key)
    nodes.add(node)
    regions.push({ kind: "field", node, target })
  }
  const allowedSections = new Set(source.bodySections)
  const tables = bindTables(article, allowedSections, source.revision, source.tables ?? [])
  for (const table of tables) {
    table.node.setAttribute(editorField, "table")
    nodes.add(table.node)
    regions.push(table)
  }
  for (const fence of bindFences(article, allowedSections, source.revision, source.fences ?? [])) {
    fence.node.setAttribute(editorField, "code")
    nodes.add(fence.node)
    regions.push(fence)
  }
  const listByStamp = new Map(
    source.listItems?.map((item) => [`${source.revision}:${item.line}`, item]),
  )
  const items = Array.from(
    article.querySelectorAll<HTMLElement>(
      ":scope > section[id] > .prose > :is(ul,ol) li[data-docs-editor-source]",
    ),
  )
  const counts = new Map<string, number>()
  for (const item of items) {
    const stamp = item.getAttribute("data-docs-editor-source")!
    counts.set(stamp, (counts.get(stamp) ?? 0) + 1)
  }
  const listFields = new Map<HTMLElement, FieldTarget>()
  for (const item of items) {
    const stamp = item.getAttribute("data-docs-editor-source")!
    const target = listByStamp.get(stamp)
    const section = item.closest("section[id]")
    if (!target || counts.get(stamp) !== 1 || !section || !allowedSections.has(section.id)) continue
    const node =
      item.children.length === 1 && item.firstElementChild?.matches("p")
        ? (item.firstElementChild as HTMLElement)
        : item
    if (Array.from(node.children).some((child) => !child.matches('ul,ol,input[type="checkbox"]')))
      continue
    const label = Array.from(node.childNodes)
      .filter((child) => child.nodeType === Node.TEXT_NODE)
      .map((child) => child.textContent)
      .join("")
    if (dataText(label) !== target.value) continue
    node.setAttribute(editorField, "list-item")
    nodes.add(node)
    listFields.set(node, target)
  }
  const nativeLists = new Map<HTMLElement, ListRegion | undefined>()
  for (const [node, target] of listFields) {
    const list = node.matches("li") ? node.closest<HTMLElement>(".prose > :is(ul, ol)") : null
    if (list) {
      if (!nativeLists.has(list)) {
        const region = literalListRegion(source.source, list, listFields)
        nativeLists.set(list, region)
        if (region) {
          // Reserve an adjacent slot only at a source boundary that already
          // separates this list from a following block (or ends the source).
          const tail = source.source.slice(region.range[1])
          if (!tail.trim() || /^(?:\r?\n)[ \t]*(?:\r?\n)/.test(tail)) {
            region.end = doc.createComment("docs editor list end")
            list.after(region.end)
          }
          regions.push(region)
        }
      }
      if (nativeLists.get(list)) continue
    }
    if (node.childElementCount || node.closest("li li")) {
      nodes.delete(node)
      node.removeAttribute(editorField)
      continue
    }
    regions.push({ kind: "field", node, target })
  }
  for (const blocks of bodyGroups) {
    const first = blocks[0]!.node
    const last = blocks.at(-1)!.node
    const start = doc.createComment("docs editor start")
    const end = doc.createComment("docs editor end")
    first.before(start)
    last.after(end)
    for (const { id, node, target, links } of blocks) {
      for (const link of links ?? []) {
        link.element.setAttribute(editorLink, link.id)
        link.element.removeAttribute("href")
      }
      if (target.quote) {
        const line = node.querySelector("p")!
        wrappedQuotes.set(node, line)
        node.replaceChildren(...Array.from(line.childNodes))
      }
      node.setAttribute(editorBlock, id)
      node.setAttribute(
        editorField,
        target.depth === 1
          ? "title"
          : target.depth
            ? "heading"
            : target.quote
              ? "quote"
              : "paragraph",
      )
      nodes.add(node)
      if (!target.depth || target.depth === 1) continue
      const anchor = node.querySelector<HTMLAnchorElement>(generatedHeadingLink)
      const linked = anchor?.getAttribute("href")
      const hash = linked ?? (node.id ? "#" + node.id : "")
      if (anchor?.parentElement === node && node.children.length === 1) {
        // A generated permalink wraps reading text. It must not create a
        // separate caret boundary while editing this native heading.
        wrappedHeadings.push({ node, anchor })
        anchor.replaceWith(...Array.from(anchor.childNodes))
        if (linked) node.setAttribute(editorHeadingLink, "")
      }
      if (!hash) continue
      for (const link of doc.querySelectorAll(
        "[data-docs-toc] a[href], .outline a[href], .docs-outline-list a[href]",
      )) {
        if (link.getAttribute("href") !== hash) continue
        const label = Array.from(link.childNodes).find(
          (child) => child.nodeType === 3 && child.textContent === target.value,
        )
        if (!label) continue
        bookmarks.push(() => {
          const current = node.isConnected ? node : doc.getElementById(hash.slice(1))
          const text = current && article.contains(current) ? current.textContent : target.value
          if (label.textContent !== text) label.textContent = text
        })
      }
    }
    regions.push({ kind: "body", start, end, blocks })
  }
  if (!regions.length && !options.mediaChanges) return undefined

  const ancestors = new Set<Element>()
  for (const node of nodes) {
    for (
      let parent = node.parentElement;
      parent && parent !== article;
      parent = parent.parentElement
    )
      ancestors.add(parent)
  }
  const originalAtomAttributes = new Map<Element, string | null>()
  function protect(element: Element) {
    for (const child of element.children) {
      if (nodes.has(child)) continue
      if (ancestors.has(child)) protect(child)
      else {
        protectedNodes.add(child)
        originalAtomAttributes.set(child, child.getAttribute("contenteditable"))
        child.setAttribute("contenteditable", "false")
      }
    }
  }
  protect(article)

  article.contentEditable = "true"
  article.setAttribute("data-docs-editor-surface", "")
  article.setAttribute("role", "textbox")
  article.setAttribute("aria-multiline", "true")
  article.setAttribute("aria-label", "Edit document")
  const controller = new AbortController()
  const { signal } = controller
  mountDraftOutline(article, signal)
  let composing = false

  function draft() {
    const changes: { span: Span; value: string }[] = options.mediaChanges?.() ?? []
    for (const node of protectedNodes) if (!article.contains(node)) throw new Error(markupMessage)
    for (const region of regions) {
      if (region.kind === "field") {
        if (!article.contains(region.node) || region.node.childElementCount)
          throw new Error(markupMessage)
        const value = dataText(region.node.textContent)
        if (value === region.target.value) continue
        if (!value)
          throw new Error(
            region.target.syntax === "list"
              ? "A list item must contain text."
              : "A title or description must contain text.",
          )
        changes.push({
          span: region.target.range,
          value:
            region.target.syntax === "yaml"
              ? JSON.stringify(value)
              : region.target.syntax === "heading"
                ? writeHeadingTitle(value)
                : literal(value),
        })
      } else if (region.kind === "table") {
        if (!article.contains(region.node)) throw new Error(markupMessage)
        const value = tableReplacement(source.source, region, literal)
        if (value !== source.source.slice(...region.target.range))
          changes.push({ span: region.target.range, value })
      } else if (region.kind === "fence") {
        if (!article.contains(region.node)) throw new Error(markupMessage)
        const value = fenceReplacement(source.source, region)
        if (value !== undefined) changes.push({ span: region.target.range, value })
      } else if (region.kind === "list") {
        const value = listReplacement(article, source, region)
        if (value !== source.source.slice(...region.range))
          changes.push({ span: region.range, value })
      } else {
        const span = [
          region.blocks[0]!.target.blockRange[0],
          region.blocks.at(-1)!.target.blockRange[1],
        ] as const
        let value = bodyReplacement(source, region, regionRange(doc, region))
        if (value && region.blocks[0]!.node === initial) {
          const eol = source.source.includes("\r\n") ? "\r\n" : "\n"
          const prefix = /\n[ \t]*\r?\n$/.test(source.source)
            ? ""
            : source.source.endsWith("\n")
              ? eol
              : eol + eol
          value = prefix + value + (source.source.endsWith("\n") ? eol : "")
        }
        if (value !== source.source.slice(...span)) changes.push({ span, value })
      }
    }
    let candidate = source.source
    for (const {
      span: [from, to],
      value,
    } of changes.sort((a, b) => b.span[0] - a.span[0])) {
      candidate = candidate.slice(0, from) + value + candidate.slice(to)
    }
    return candidate
  }

  let restoreSelection: (() => void) | undefined
  let executingCommand = false
  let formatting = false

  function wholeInlineReplacement(edit: Range, value: string) {
    if (edit.collapsed || !value.trim() || /[\r\n]/.test(value)) return false
    const start = edit.startContainer
    const inline = (start instanceof Element ? start : start.parentElement)?.closest(
      `[${editorLink}], p[${editorBlock}] > code`,
    )
    if (!inline || !inline.contains(edit.endContainer) || edit.toString() !== inline.textContent)
      return false
    // Chromium may drop a link or code wrapper when replacing its entire label.
    // Use a single native undo transaction and escape inserted text.
    const replacement = inline.cloneNode(false) as Element
    replacement.textContent = value
    const selection = doc.getSelection()
    if (!selection) return false
    const whole = doc.createRange()
    whole.selectNode(inline)
    selection.removeAllRanges()
    selection.addRange(whole)
    executingCommand = true
    try {
      if (doc.execCommand("insertHTML", false, replacement.outerHTML)) return true
      selection.removeAllRanges()
      selection.addRange(edit)
      return false
    } finally {
      executingCommand = false
    }
  }

  function linkBoundary(edit: StaticRange | Range, structural: boolean) {
    // Preserve authored link identities without walking all links on each
    // keystroke. Only a real range which starts and ends outside needs a scan.
    const inside = (node: Node) =>
      (node instanceof Element ? node : node.parentElement)?.closest(`[${editorLink}]`)
    const start = inside(edit.startContainer)
    const end = inside(edit.endContainer)
    if (start || end) return start !== end || structural
    if (
      edit.collapsed ||
      !boundLinks.length ||
      (edit.startContainer === edit.endContainer && edit.startContainer instanceof Text)
    )
      return false
    const affected = doc.createRange()
    affected.setStart(edit.startContainer, edit.startOffset)
    affected.setEnd(edit.endContainer, edit.endOffset)
    return Array.from(article.querySelectorAll(`[${editorLink}]`)).some((element) =>
      affected.intersectsNode(element),
    )
  }

  function atRegionBoundary(node: HTMLElement, edit: Range | undefined, action: string) {
    if (!edit?.collapsed || !/^delete.*(?:Backward|Forward)$/.test(action)) return false
    if (!node.contains(edit.startContainer)) return true
    const edge = doc.createRange()
    edge.selectNodeContents(node)
    if (action.endsWith("Backward")) edge.setEnd(edit.startContainer, edit.startOffset)
    else edge.setStart(edit.endContainer, edit.endOffset)
    if (node.matches("pre")) return !edge.toString() && !edge.cloneContents().querySelector("br")
    return !edge.toString().trim()
  }

  function listStructureBlocked(
    list: Pick<ListRegion, "node" | "numbering" | "end">,
    edit: Range | undefined,
    action: string,
  ) {
    if (!edit) return true
    const anchor =
      edit.startContainer instanceof Element
        ? edit.startContainer
        : edit.startContainer.parentElement
    const item = anchor?.closest("li")
    if (!(item instanceof HTMLElement) || !list.node.contains(item)) return true
    if (action === "insertParagraph") {
      if (dataText(item.textContent))
        return !!list.numbering && list.numbering.start + list.node.children.length > 999_999_999
      return !(
        edit.collapsed &&
        item === list.node.lastElementChild &&
        (list.node.hasAttribute(listAttribute) ||
          (list.node.childElementCount > 1 &&
            list.end?.isConnected &&
            list.node.nextSibling === list.end))
      )
    }
    if (
      (action.endsWith("Backward") && item === list.node.firstElementChild) ||
      (action.endsWith("Forward") && item === list.node.lastElementChild)
    )
      return atRegionBoundary(item, edit, action)
    return false
  }

  function canInsertHardBreak(edit: Range | undefined) {
    if (!edit?.collapsed || !source.file.endsWith(".md")) return false
    const node = edit.startContainer
    const paragraph = (node instanceof Element ? node : node.parentElement)?.closest("p")
    if (!paragraph?.hasAttribute(editorBlock) || node.parentNode !== paragraph) return false
    if (node.nodeType !== Node.TEXT_NODE || paragraph.querySelector(":scope > :not(br)"))
      return false
    const text = node.textContent ?? ""
    return !!text.slice(0, edit.startOffset).trim() && !!text.slice(edit.startOffset).trim()
  }

  function crossesDraftStructure(range: Range | StaticRange) {
    if (range.collapsed) return false
    const fence = newFence(range.startContainer)
    if (fence || newFence(range.endContainer)) return fence !== newFence(range.endContainer)
    const first = draftList(range.startContainer)
    const last = draftList(range.endContainer)
    if (first || last) return first !== last
    if (!(range instanceof Range)) return false
    if (range.startContainer === range.endContainer && range.startContainer instanceof Text)
      return false
    const structures = article.querySelectorAll(
      `[${listAttribute}], pre[data-docs-editor-fence], hr[data-docs-editor-rule]`,
    )
    return Array.from(structures).some((node) => range.intersectsNode(node))
  }

  function newFence(node: Node) {
    return (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(
      "pre[data-docs-editor-fence]",
    )
  }

  // WebKit dispatches beforeinput during execCommand. Only admit the
  // synchronous native event for a command already checked by this surface.
  function runCommand(command: () => boolean) {
    const previous = executingCommand
    executingCommand = true
    try {
      return command()
    } finally {
      executingCommand = previous
    }
  }
  function perform(event: Event, command: () => boolean) {
    event.preventDefault()
    if (!runCommand(command)) options.notice(markupMessage)
  }
  function editTable(cell: HTMLTableCellElement, action: TableAction) {
    if (
      composing ||
      options.busy() ||
      !article.contains(cell) ||
      !tables.some((region) => region.node.contains(cell)) ||
      tableCell(cell) !== cell
    )
      return
    if (!runCommand(() => changeTable(cell, action)))
      options.notice("This table change is unavailable.")
  }

  mountListInput(article, nativeLists, signal, () => composing || options.busy(), perform)
  const leaveInline = mountInlineHistory(article, signal)
  const deletePair = mountPairDeletion(article, signal, options.notice)
  // Native editing may replace a mapped block. Use the index as a hint and
  // check live boundaries even on a hit, especially for extended selections.
  const byNode = new WeakMap<Element, Region>()
  for (const region of regions) {
    if (region.kind === "body") {
      for (const block of region.blocks) byNode.set(block.node, region)
    } else byNode.set(region.node, region)
  }
  function regionAt(node: Node) {
    let element = node instanceof Element ? node : node.parentElement
    while (element && element !== article) {
      const region = byNode.get(element)
      if (region) return region
      element = element.parentElement
    }
  }
  let lastRegion: Region | undefined

  function guard(event: InputEvent) {
    if (event.target instanceof Element && event.target.closest("[data-docs-editor-media-fields]"))
      return
    if (
      executingCommand ||
      (formatting && /^(?:formatBold|formatItalic|formatStrikeThrough)$/.test(event.inputType))
    )
      return
    if (options.busy()) return event.preventDefault()
    const selection = doc.getSelection()
    if (/^history(?:Undo|Redo)$/.test(event.inputType)) {
      restoreSelection = blockHistory(selection)
      return
    }
    const targetRanges = event.getTargetRanges?.() ?? []
    const selected = selection?.rangeCount ? selection.getRangeAt(0) : undefined
    if (
      initial?.isConnected &&
      event.inputType === "insertParagraph" &&
      selected?.collapsed &&
      title?.contains(selected.startContainer) &&
      selected.startContainer === title.firstChild &&
      selected.startOffset === title.textContent.length
    ) {
      event.preventDefault()
      selection?.collapse(initial, 0)
      return
    }
    // Browsers can narrow a beforeinput target to the editable side of an atom.
    // Keep the reader's full selection in the guard, so a cross-atom mutation
    // never silently edits just the narrowed portion.
    const affected = [
      ...targetRanges,
      ...(selected && (!selected.collapsed || !targetRanges.length) ? [selected] : []),
    ]
    // A burst of typing usually stays in one region. Check the live
    // boundaries even on a cache hit, including after splits and undo.
    const covers = (region: Region) => {
      if (region.kind === "body" && (!region.start.isConnected || !region.end.isConnected))
        return false
      const range = regionRange(doc, region)
      return (
        affected.length > 0 &&
        affected.every(
          (edit) =>
            contains(range, edit.startContainer, edit.startOffset) &&
            contains(range, edit.endContainer, edit.endOffset),
        )
      )
    }
    const hint = affected.length && regionAt(affected[0]!.startContainer)
    const candidate = hint || lastRegion
    const allowed = candidate && covers(candidate) ? candidate : regions.find(covers)
    lastRegion = allowed
    if (allowed?.kind === "table") {
      const cell = selected && tableCell(selected.startContainer)
      if (
        !cell ||
        !selected ||
        !cell.contains(selected.endContainer) ||
        !affected.every(
          (edit) => cell.contains(edit.startContainer) && cell.contains(edit.endContainer),
        ) ||
        atRegionBoundary(cell, selected, event.inputType) ||
        !/^(?:insert(?:Text|CompositionText|ReplacementText|Paragraph)|delete(?!ByDrag))/.test(
          event.inputType,
        ) ||
        /[\r\n]/.test(event.data ?? "")
      ) {
        event.preventDefault()
        options.notice(atomMessage)
      } else if (event.inputType === "insertParagraph") {
        perform(event, () => navigateTable(cell, false, true))
      }
      return
    }
    // The browser creates these paragraphs in the same native undo history.
    // New paragraphs share a source gap. Allow edits between them, but never
    // absorb the surrounding list or any existing source block.
    let exit: HTMLElement[] | undefined
    if (!allowed && selected) {
      for (const region of regions) {
        if (region.kind !== "list") continue
        exit = listExitProseFor(region, [...affected, selected])
        if (exit) break
      }
    }
    if (exit?.length) {
      const edge = event.inputType.endsWith("Forward") ? exit.at(-1)! : exit[0]!
      const crossesOuterEdge =
        selected?.collapsed &&
        edge.contains(selected.startContainer) &&
        atRegionBoundary(edge, selected, event.inputType)
      if (
        crossesOuterEdge ||
        /^format|^insert(?:OrderedList|UnorderedList|FromDrop|LineBreak)$/.test(event.inputType)
      ) {
        event.preventDefault()
        options.notice(atomMessage)
      }
      return
    }
    if (selection && selected && !composing) {
      const change = blockInput(event, selected, source.file.endsWith(".md"))
      // Backspace at the first heading can target the preceding protected
      // node. Only replace a block entirely within one mapped body interval.
      if (
        change &&
        regions.some((region) => {
          if (region.kind !== "body" || !region.start.isConnected || !region.end.isConnected)
            return false
          const range = regionRange(doc, region)
          return (
            contains(range, change.block, 0) &&
            contains(range, change.block, change.block.childNodes.length)
          )
        })
      ) {
        return perform(event, () => replaceBlock(change, selection))
      }
      if (allowed?.kind === "body" && source.file.endsWith(".md")) {
        const inline = inlineInput(event, selected, leaveInline)
        if (inline) return perform(event, () => inline(selection))
      }
    }
    const fence =
      allowed?.kind === "fence" ? allowed.node : selected && newFence(selected.startContainer)
    const list = selected && draftList(selected.startContainer)
    const marker = list && listMarker(list.getAttribute(listAttribute)!)
    const draft = list && marker && { node: list, numbering: marker.numbering }
    if (
      !allowed ||
      (selected && crossesDraftStructure(selected)) ||
      affected.some(crossesDraftStructure) ||
      (draft && listStructureBlocked(draft, selected, event.inputType)) ||
      /^format|^insert(?:OrderedList|UnorderedList|FromDrop)$/.test(event.inputType) ||
      (event.inputType === "insertLineBreak" &&
        !fence &&
        (allowed.kind !== "body" || !canInsertHardBreak(selected))) ||
      (fence && atRegionBoundary(fence, selected, event.inputType)) ||
      (allowed.kind === "field" &&
        (event.inputType === "insertParagraph" ||
          (allowed.target.syntax === "list" &&
            atRegionBoundary(allowed.node, selected, event.inputType)))) ||
      (allowed.kind === "list" && listStructureBlocked(allowed, selected, event.inputType))
    ) {
      event.preventDefault()
      options.notice(atomMessage)
    } else if (
      list &&
      event.inputType === "insertParagraph" &&
      !list.lastElementChild?.textContent?.trim()
    ) {
      perform(event, () => exitList(doc))
    } else if (fence && event.inputType === "insertParagraph") {
      perform(event, () =>
        selection && selected && !composing && !event.isComposing
          ? breakCodeLine(fence, selection)
          : doc.execCommand("insertLineBreak"),
      )
    } else if (affected.some((edit) => linkBoundary(edit, event.inputType === "insertParagraph"))) {
      event.preventDefault()
      options.notice(linkBoundaryMessage)
    } else if (selection && selected && !composing && !event.isComposing) {
      if (allowed.kind === "body" || allowed.kind === "list") {
        const task = taskInput(event, selected, nativeLists)
        if (task) return perform(event, () => task(selection))
        if (
          event.inputType === "insertText" &&
          event.cancelable &&
          event.data &&
          selected.collapsed &&
          article.hasAttribute("data-docs-editor-cjk") &&
          selected.startContainer instanceof Text &&
          selected.startContainer.parentElement?.matches("p, h2, h3, h4, h5, h6, li, blockquote")
        ) {
          const wide = cjkPunctuation(
            selected.startContainer.data,
            selected.startOffset,
            event.data,
          )
          if (wide) {
            const node = selected.startContainer
            const offset = selected.startOffset
            const key = event.data
            const quote = pairedInput(event, selected, wide)
            if (quote && (wide === "”" || wide === "’"))
              return perform(event, () => quote(selection))
            const replacement = quote ? wide + (wide === "“" ? "”" : "’") : wide
            return perform(event, () => {
              const changed = convertPunctuation(selection, node, offset, key, replacement)
              if (quote && changed) selection.modify("move", "backward", "character")
              return changed
            })
          }
        }
        const pair = pairedInput(event, selected) ?? deletePair(event, selected)
        if (pair) return perform(event, () => pair(selection))
      }
      if (
        event.inputType === "insertText" &&
        event.data &&
        wholeInlineReplacement(selected, event.data)
      )
        event.preventDefault()
    }
  }

  function report() {
    for (const update of bookmarks) update()
    // Do not walk/serialize the entire article on each keystroke. The draft is
    // serialized only on save, never while native typing or IME is active.
    options.change(true)
    options.notice("")
    updateFormat()
  }

  function formatParagraphs(range: Range | undefined) {
    if (!range || (!range.collapsed && !range.toString().trim())) return
    const paragraph = (node: Node) =>
      (node instanceof Element ? node : node.parentElement)?.closest(`p[${editorBlock}]`)
    const first = paragraph(range.startContainer)
    const last = paragraph(range.endContainer)
    if (!first || !last || !article.contains(first) || first.parentElement !== last.parentElement)
      return
    if (
      first !== last &&
      !regions.some((region) => {
        if (region.kind !== "body" || !region.start.isConnected || !region.end.isConnected)
          return false
        const editable = regionRange(doc, region)
        return (
          contains(editable, range.startContainer, range.startOffset) &&
          contains(editable, range.endContainer, range.endOffset)
        )
      })
    )
      return
    const blocks = []
    for (let node: Element | null = first; node; node = node.nextElementSibling) {
      // Never format through a heading, component, or protected prose atom.
      if (
        !node.matches(`p[${editorBlock}]`) ||
        node.closest('[contenteditable="false"]') ||
        node.querySelector("br")
      )
        return
      blocks.push(node)
      if (node === last) return blocks
    }
  }

  function isFormatAllowed(kind: FormatAction, paragraphs: Element[], range: Range) {
    const opposite =
      kind === "bold"
        ? "em, i, del, strike, s"
        : kind === "italic"
          ? "strong, b, del, strike, s"
          : "strong, b, em, i"
    return !paragraphs.some((paragraph) =>
      Array.from(paragraph.querySelectorAll(`${opposite}, code, [${editorLink}]`)).some((mark) =>
        range.intersectsNode(mark),
      ),
    )
  }

  function markState(kind: FormatAction, paragraphs: Element[], range: Range): InlineFormat {
    if (range.collapsed) return doc.queryCommandState(kind)
    const selector = kind === "bold" ? "strong, b" : kind === "italic" ? "em, i" : "del, strike, s"
    let marked = false
    let plain = false
    for (const paragraph of paragraphs) {
      const walker = doc.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
      for (let leaf = walker.nextNode(); leaf; leaf = walker.nextNode()) {
        if (!range.intersectsNode(leaf)) continue
        const value = leaf.textContent ?? ""
        const start = leaf === range.startContainer ? range.startOffset : 0
        const end = leaf === range.endContainer ? range.endOffset : value.length
        if (!value.slice(start, end).trim()) continue
        if (leaf.parentElement?.closest(selector)) marked = true
        else plain = true
        if (marked && plain) return "mixed"
      }
    }
    return marked
  }

  let formatFrame: number | undefined
  let lastFormat: FormatState = {}
  let bookmark: { anchor: Node; anchorOffset: number; focus: Node; focusOffset: number } | undefined
  const view = doc.defaultView
  function updateFormat() {
    if (!options.formatState || !view || formatFrame !== undefined) return
    formatFrame = view.requestAnimationFrame(() => {
      formatFrame = undefined
      // Moving focus to the controls must not clear the selection they apply to.
      if (doc.activeElement?.closest("[data-docs-editor-format]")) return
      const selection = doc.getSelection()
      const range = selection?.rangeCount ? selection.getRangeAt(0) : undefined
      const paragraphs = formatParagraphs(range)
      const active = doc.activeElement === article && !composing
      const state: Partial<Record<FormatAction, InlineFormat>> = {}
      bookmark = undefined
      if (active && paragraphs && range && selection?.anchorNode && selection.focusNode) {
        bookmark = {
          anchor: selection.anchorNode,
          anchorOffset: selection.anchorOffset,
          focus: selection.focusNode,
          focusOffset: selection.focusOffset,
        }
        for (const kind of ["bold", "italic", "strikeThrough"] as const)
          if (isFormatAllowed(kind, paragraphs, range))
            state[kind] = markState(kind, paragraphs, range)
      }
      if (
        state.bold === lastFormat.bold &&
        state.italic === lastFormat.italic &&
        state.strikeThrough === lastFormat.strikeThrough
      )
        return
      lastFormat = state
      options.formatState?.(state)
    })
  }

  function toggleFormat(kind: FormatAction) {
    if (options.busy() || composing) return
    const selection = doc.getSelection()
    if (!selection) return
    if (doc.activeElement !== article) {
      if (!doc.activeElement?.closest("[data-docs-editor-format]") || !bookmark) return
      const { anchor, anchorOffset, focus, focusOffset } = bookmark
      if (!article.contains(anchor) || !article.contains(focus)) return
      const indexValid = (node: Node, offset: number) =>
        offset <= (node.nodeType === 3 ? (node.textContent?.length ?? 0) : node.childNodes.length)
      if (!indexValid(anchor, anchorOffset) || !indexValid(focus, focusOffset)) return
      article.focus({ preventScroll: true })
      selection.setBaseAndExtent(anchor, anchorOffset, focus, focusOffset)
    }
    const range = selection.rangeCount ? selection.getRangeAt(0) : undefined
    const paragraphs = formatParagraphs(range)
    if (!paragraphs || !range)
      return options.notice("Place the caret or select text in adjacent editable paragraphs.")
    if (!isFormatAllowed(kind, paragraphs, range))
      return options.notice("Select plain text to change its formatting.")
    // Use the same native transaction for shortcuts and visible controls.
    formatting = true
    try {
      doc.execCommand(kind)
    } finally {
      formatting = false
      updateFormat()
    }
  }

  article.addEventListener(
    "keydown",
    (event) => {
      if (
        event.target instanceof Element &&
        event.target.closest("[data-docs-editor-media-fields]")
      )
        return
      const key = event.key.toLowerCase()
      if (
        tables.length &&
        !event.defaultPrevented &&
        !event.isComposing &&
        !composing &&
        doc.activeElement === article &&
        !options.busy() &&
        !event.ctrlKey &&
        !event.metaKey
      ) {
        const selection = doc.getSelection()
        const cell = selection && tableCell(selection.anchorNode)
        if (cell && cell.contains(selection.focusNode)) {
          if (!event.altKey && (key === "tab" || key === "enter")) {
            if (!event.shiftKey)
              return perform(event, () => navigateTable(cell, false, key === "enter"))
            if (navigateTable(cell, true, key === "enter") || key === "enter")
              event.preventDefault()
            return
          }
          if (event.shiftKey && event.altKey && /^arrow(up|down|left|right)$/.test(key)) {
            event.preventDefault()
            editTable(cell, key.slice(5) as TableAction)
            return
          }
        }
      }
      if (
        key === "enter" &&
        event.metaKey !== event.ctrlKey &&
        !event.altKey &&
        !event.shiftKey &&
        !event.defaultPrevented &&
        !event.isComposing &&
        !composing &&
        !options.busy()
      ) {
        const selection = doc.getSelection()
        const pre = selection?.isCollapsed && selection.focusNode && newFence(selection.focusNode)
        if (pre && article.contains(pre)) {
          selection.collapse(pre, pre.childNodes.length)
          return perform(event, () =>
            doc.execCommand(
              "insertHTML",
              false,
              '<p data-docs-editor-block="" data-docs-editor-field="paragraph"><br></p>',
            ),
          )
        }
      }
      if (
        (key !== "b" && key !== "i") ||
        event.metaKey === event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        event.defaultPrevented ||
        doc.activeElement !== article ||
        event.isComposing ||
        composing
      )
        return
      event.preventDefault()
      if (!event.repeat) toggleFormat(key === "b" ? "bold" : "italic")
    },
    { signal },
  )
  if (options.formatState) {
    doc.addEventListener("selectionchange", updateFormat, { signal })
    doc.addEventListener("focusin", updateFormat, { signal })
  }

  mountSelectionScopes(article, signal)
  article.addEventListener("beforeinput", guard, { signal })
  article.addEventListener(
    "compositionstart",
    () => {
      composing = true
      updateFormat()
    },
    { signal },
  )
  article.addEventListener(
    "compositionend",
    () => {
      composing = false
      report()
    },
    { signal },
  )
  article.addEventListener(
    "input",
    (event) => {
      if (event instanceof InputEvent && /^history(?:Undo|Redo)$/.test(event.inputType)) {
        for (const region of tables)
          region.node
            .querySelector(":scope > table[contenteditable=false]")
            ?.removeAttribute("contenteditable")
      }
      restoreSelection?.()
      restoreSelection = undefined
      if (!composing && !(event instanceof InputEvent && event.isComposing)) report()
    },
    { signal },
  )
  article.addEventListener(
    "paste",
    (event) => {
      if (
        event.target instanceof Element &&
        event.target.closest("[data-docs-editor-media-fields]")
      )
        return
      event.preventDefault()
      const value = event.clipboardData?.getData("text/plain")
      const selection = doc.getSelection()
      const edit = selection?.rangeCount ? selection.getRangeAt(0) : undefined
      if (!value || !edit || options.busy()) return
      const cell = tableCell(edit.startContainer)
      if (cell) {
        if (!cell.contains(edit.endContainer)) return options.notice(atomMessage)
        doc.execCommand("insertText", false, value.replace(/[\r\n\t]+/g, " "))
        return
      }
      const multiline = /[\r\n]/.test(value)
      if (linkBoundary(edit, multiline)) return options.notice(linkBoundaryMessage)
      const allowed = regions.find((region) => {
        if (region.kind === "list" && listExitProseFor(region, [edit])) return true
        const range = regionRange(doc, region)
        return (
          contains(range, edit.startContainer, edit.startOffset) &&
          contains(range, edit.endContainer, edit.endOffset) &&
          (region.kind === "body" || region.kind === "fence" || !multiline)
        )
      })
      if (
        !allowed ||
        allowed.kind === "table" ||
        crossesDraftStructure(edit) ||
        (multiline && draftList(edit.startContainer))
      )
        return options.notice(atomMessage)
      if ((allowed.kind === "fence" || newFence(edit.startContainer)) && multiline) {
        // Insert a single text node so each newline stays inside the same
        // code element. Never use the clipboard's HTML representation.
        insertCodeText(doc, value)
      } else if (!wholeInlineReplacement(edit, value)) doc.execCommand("insertText", false, value)
    },
    { signal },
  )
  article.addEventListener("drop", (event) => event.preventDefault(), { signal })
  function suppressNavigation(event: MouseEvent) {
    if (
      event.target instanceof Element &&
      event.target.closest(`[${editorLink}], [${editorBlock}] a[href^="#"]`)
    )
      event.preventDefault()
  }
  article.addEventListener("click", suppressNavigation, { signal })
  article.addEventListener("auxclick", suppressNavigation, { signal })

  return {
    get composing() {
      return composing
    },
    toggleFormat,
    editTable,
    draft() {
      return composing ? undefined : draft()
    },
    focusTitle() {
      if (!title) return false
      article.focus({ preventScroll: true })
      doc.getSelection()?.collapse(title.firstChild ?? title, 0)
      return true
    },
    dispose() {
      controller.abort()
      if (formatFrame !== undefined) view?.cancelAnimationFrame(formatFrame)
      for (const region of regions) {
        if (region.kind === "body") {
          region.start.remove()
          region.end.remove()
        } else if (region.kind === "list") region.end?.remove()
        else if (region.kind === "table") restoreTable(region)
        else if (region.kind === "fence") region.restore()
      }
      if (initial && !initial.textContent) initial.remove()
      for (const [node, line] of wrappedQuotes) {
        if (!article.contains(node)) continue
        line.replaceChildren(...Array.from(node.childNodes))
        node.replaceChildren("\n", line, "\n")
      }
      for (const { node, anchor } of wrappedHeadings) {
        if (!article.contains(node)) continue
        anchor.replaceChildren(...Array.from(node.childNodes))
        node.append(anchor)
      }
      const linkByID = new Map(boundLinks.map((link) => [link.id, link]))
      for (const node of article.querySelectorAll(
        `[${editorField}], [${editorBlock}], [${editorHeadingLink}], [${editorLink}]`,
      )) {
        const link = linkByID.get(node.getAttribute(editorLink) ?? "")
        if (link) node.setAttribute("href", link.href)
        node.removeAttribute(editorField)
        node.removeAttribute(editorBlock)
        node.removeAttribute(listAttribute)
        node.removeAttribute(editorHeadingLink)
        node.removeAttribute(editorLink)
      }
      for (const [node, value] of originalAtomAttributes) {
        if (value === null) node.removeAttribute("contenteditable")
        else node.setAttribute("contenteditable", value)
      }
      for (const [name, value] of attributes) {
        if (value === null) article.removeAttribute(name)
        else article.setAttribute(name, value)
      }
    },
  }
}
