// Framework-neutral browser adapter. The editable root owns native selection,
// history and composition; these spans only determine which source a draft may replace.
type Span = readonly [number, number]
type InlinePart = { value: string; mark?: "strong" | "emphasis" }
type ProseTarget = {
  line: number
  range: Span
  blockRange: Span
  depth?: number
  value: string
  inline?: (InlinePart & { raw: string })[]
}
type FieldTarget = { range: Span; value: string; syntax: "yaml" | "heading" }
export interface EditSource {
  file: string
  source: string
  revision: string
  prose: ProseTarget[]
  bodySections: string[]
  title?: FieldTarget
  description?: FieldTarget
}

type Block = { node: HTMLElement; target: Omit<ProseTarget, "line">; id: string }
type Region =
  | { kind: "body"; start: Comment; end: Comment; blocks: Block[] }
  | { kind: "field"; node: HTMLElement; target: FieldTarget }

const atomMessage =
  "This selection crosses protected document content. Edit within the text or use Workbench."
const markupMessage =
  "This change cannot be saved without changing unsupported Markdown or layout. Use Undo or Workbench."
const editableTag = /^(?:P|H[2-6])$/
const editorField = "data-docs-editor-field"
const editorBlock = "data-docs-editor-block"
const editorHeadingLink = "data-docs-editor-heading-link"
const generatedHeadingLink =
  ":scope > a[data-docs-heading-anchor]:not([data-docs-heading-permalink])"

function dataText(value: string) {
  return value.replace(/\u00a0/g, " ").trim()
}

function literal(value: string) {
  return value
    .replace(/[\\`*_[\]<>#{}|~]/g, "\\$&")
    .replace(/&(?=(?:[a-z][a-z\d]*|#(?:x[\da-f]+|\d+));)/gi, "\\&")
    .replace(/^(?:[+\-=]|\d+[.)])(?=\s|$)/, (marker) =>
      marker.length === 1 ? "\\" + marker : marker.slice(0, -1) + "\\" + marker.slice(-1),
    )
}

function contains(range: Range, node: Node, offset: number) {
  return range.comparePoint(node, offset) === 0
}

function regionRange(doc: Document, region: Region) {
  const range = doc.createRange()
  if (region.kind === "field") range.selectNodeContents(region.node)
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

function readInline(node: Element, reading = false, heading = false) {
  const parts: InlinePart[] = []
  function visit(parent: ParentNode, mark?: InlinePart["mark"]) {
    for (const child of parent.childNodes) {
      if (child.nodeType === 3) {
        const value = child.textContent ?? ""
        if (!value) continue
        const previous = parts.at(-1)
        if (previous && previous.mark === mark) previous.value += value
        else parts.push({ value, mark })
        continue
      }
      if (!(child instanceof Element)) throw new Error(markupMessage)
      if (!reading && child.matches("br") && parent === node && child === node.lastChild) continue
      if (!reading && child.matches("span[style]") && child.attributes.length === 1) {
        // Chromium sometimes adds an inline paint wrapper when two blocks join.
        visit(child, mark)
      } else if (!reading && heading && child.matches('a[href^="#"]') && !child.children.length) {
        visit(child, mark)
      } else if (
        !heading &&
        !mark &&
        !child.attributes.length &&
        child.matches("strong, b, em, i")
      ) {
        visit(child, child.matches("strong, b") ? "strong" : "emphasis")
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

function writeInline(parts: readonly InlinePart[], original?: ProseTarget["inline"]) {
  return parts
    .map((part, index) => {
      const existing = original?.[index]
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
      if (!part.mark) return literal(part.value)
      // Spaces selected at the edge of a mark belong outside the Markdown
      // delimiters, otherwise the text comes back unstyled on the next render.
      const text = part.value.trim()
      if (!text) return part.value
      const marker = part.mark === "strong" ? "**" : "*"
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
  const matchesByNode = new Map<HTMLElement, { stamp: string; target: ProseTarget }>()
  const counts = new Map<string, number>()
  for (const node of ordered) {
    if (!node || !editableTag.test(node.tagName)) continue
    const stamp = node.getAttribute("data-docs-editor-source")
    if (!stamp) continue
    counts.set(stamp, (counts.get(stamp) ?? 0) + 1)
    const target = byStamp.get(stamp)
    if (!target) continue
    const headingLink = node.tagName !== "P" && node.querySelector(generatedHeadingLink)
    const text = headingLink || node
    const depth = node.tagName === "P" ? undefined : Number(node.tagName.slice(1))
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
    matchesByNode.set(node, { stamp, target })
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
    current!.push({ node, target, id: String(target.blockRange[0]) })
  }
  return groups
}

function extractBlocks(fragment: DocumentFragment) {
  const result: { id: string | null; depth?: number; value: string; inline: InlinePart[] }[] = []
  function visit(parent: ParentNode) {
    for (const child of parent.childNodes) {
      if (child.nodeType === 8 || (child.nodeType === 3 && !child.textContent?.trim())) continue
      if (!(child instanceof Element)) throw new Error(markupMessage)
      if (child.matches("section, .prose, .article-title")) {
        visit(child)
        continue
      }
      if (!child.matches("p, h1, h2, h3, h4, h5, h6, div")) throw new Error(markupMessage)
      const depth = child.tagName.startsWith("H") ? Number(child.tagName.slice(1)) : undefined
      const inline = readInline(child, false, depth !== undefined)
      for (const part of inline) part.value = part.value.replace(/\u00a0/g, " ")
      while (inline.length && !inline[0]!.value.trim()) inline.shift()
      while (inline.length && !inline.at(-1)!.value.trim()) inline.pop()
      if (inline.length) {
        inline[0]!.value = inline[0]!.value.trimStart()
        inline.at(-1)!.value = inline.at(-1)!.value.trimEnd()
      }
      const value = inline.map((part) => part.value).join("")
      if (/[\r\n]/.test(value)) throw new Error(markupMessage)
      result.push({ id: child.getAttribute(editorBlock), depth, value, inline })
    }
  }
  visit(fragment)
  return result
}

function bodyReplacement(
  source: EditSource,
  region: Extract<Region, { kind: "body" }>,
  range: Range,
) {
  const blocks = extractBlocks(range.cloneContents())
  const title = region.blocks[0]?.target.depth === 1 ? region.blocks[0] : undefined
  if (title && (blocks[0]?.id !== title.id || blocks[0]?.depth !== 1 || !blocks[0]?.value))
    throw new Error("The document title must contain text.")
  if (blocks.some((block) => block.depth === 1 && block.id !== title?.id))
    throw new Error(markupMessage)
  const originals = new Map(
    region.blocks.map((block, index) => [block.id, { ...block.target, index }]),
  )
  const seen = new Set<string>()
  const eol = source.source.includes("\r\n") ? "\r\n" : "\n"
  const result: string[] = []
  let previous: ReturnType<typeof originals.get>
  for (const block of blocks) {
    if (!block.value) continue
    const authored = block.id ? originals.get(block.id) : undefined
    const duplicate = block.id !== null && seen.has(block.id)
    const original = duplicate ? undefined : authored
    if (block.id) seen.add(block.id)
    // Chromium splits a native heading by cloning its tag and source ID.
    // Only the original fragment keeps heading semantics; Enter starts prose.
    const depth = duplicate && authored?.depth === block.depth ? undefined : block.depth
    const compatible = original?.depth === depth && original
    const value =
      compatible && sameInline(block.inline, compatible.inline ?? [{ value: compatible.value }])
        ? source.source.slice(...compatible.range)
        : writeInline(block.inline, compatible ? compatible.inline : undefined)
    const prefix = compatible
      ? source.source.slice(compatible.blockRange[0], compatible.range[0])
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

export function mountDocumentSurface(
  article: HTMLElement,
  source: EditSource,
  options: { change(dirty: boolean): void; notice(text: string): void; busy(): boolean },
) {
  const doc = article.ownerDocument
  const bookmarks: Array<() => void> = []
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
  const joinedTitle = titleProseBlock(article, source, bodyGroups[0]?.[0])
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
  for (const blocks of bodyGroups) {
    const first = blocks[0]!.node
    const last = blocks.at(-1)!.node
    const start = doc.createComment("docs editor start")
    const end = doc.createComment("docs editor end")
    first.before(start)
    last.after(end)
    for (const { id, node, target } of blocks) {
      node.setAttribute(editorBlock, id)
      node.setAttribute(
        editorField,
        target.depth === 1 ? "title" : target.depth ? "heading" : "paragraph",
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
          const text = node.isConnected ? node.textContent : target.value
          if (label.textContent !== text) label.textContent = text
        })
      }
    }
    regions.push({ kind: "body", start, end, blocks })
  }
  if (!regions.length) return undefined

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
  let composing = false

  function draft() {
    const changes: { span: Span; value: string }[] = []
    for (const node of protectedNodes) if (!article.contains(node)) throw new Error(markupMessage)
    for (const region of regions) {
      if (region.kind === "field") {
        if (!article.contains(region.node) || region.node.childElementCount)
          throw new Error(markupMessage)
        const value = dataText(region.node.textContent)
        if (value === region.target.value) continue
        if (!value) throw new Error("A title or description must contain text.")
        changes.push({
          span: region.target.range,
          value: region.target.syntax === "yaml" ? JSON.stringify(value) : literal(value),
        })
      } else {
        const span = [
          region.blocks[0]!.target.blockRange[0],
          region.blocks.at(-1)!.target.blockRange[1],
        ] as const
        const value = bodyReplacement(source, region, regionRange(doc, region))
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

  function guard(event: InputEvent) {
    if (options.busy()) return event.preventDefault()
    if (/^history(?:Undo|Redo)$/.test(event.inputType)) return
    const selection = doc.getSelection()
    const targetRanges = event.getTargetRanges?.() ?? []
    const selected = selection?.rangeCount ? selection.getRangeAt(0) : undefined
    // Browsers can narrow a beforeinput target to the editable side of an atom.
    // Keep the reader's full selection in the guard, so a cross-atom mutation
    // never silently edits just the narrowed portion.
    const affected = [
      ...targetRanges,
      ...(selected && (!selected.collapsed || !targetRanges.length) ? [selected] : []),
    ]
    const allowed = regions.find((region) => {
      if (region.kind === "body" && (!region.start.isConnected || !region.end.isConnected))
        return false
      const range = regionRange(doc, region)
      return (
        affected.length &&
        affected.every(
          (edit) =>
            contains(range, edit.startContainer, edit.startOffset) &&
            contains(range, edit.endContainer, edit.endOffset),
        )
      )
    })
    if (
      !allowed ||
      /^format|^insert(?:OrderedList|UnorderedList|FromDrop|LineBreak)$/.test(event.inputType) ||
      (allowed.kind === "field" && event.inputType === "insertParagraph")
    ) {
      event.preventDefault()
      options.notice(atomMessage)
    }
  }

  function report() {
    for (const update of bookmarks) update()
    // Do not walk/serialize the entire article on each keystroke. The draft is
    // serialized only on save, never while native typing or IME is active.
    options.change(true)
    options.notice("")
  }

  article.addEventListener("beforeinput", guard, { signal })
  article.addEventListener(
    "compositionstart",
    () => {
      composing = true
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
      if (!composing && !(event instanceof InputEvent && event.isComposing)) report()
    },
    { signal },
  )
  article.addEventListener(
    "paste",
    (event) => {
      event.preventDefault()
      const value = event.clipboardData?.getData("text/plain")
      const selection = doc.getSelection()
      const edit = selection?.rangeCount ? selection.getRangeAt(0) : undefined
      if (!value || !edit || options.busy()) return
      if (
        !regions.some((region) => {
          const range = regionRange(doc, region)
          return (
            contains(range, edit.startContainer, edit.startOffset) &&
            contains(range, edit.endContainer, edit.endOffset) &&
            (region.kind !== "field" || !/[\r\n]/.test(value))
          )
        })
      )
        return options.notice(atomMessage)
      doc.execCommand("insertText", false, value)
    },
    { signal },
  )
  article.addEventListener("drop", (event) => event.preventDefault(), { signal })
  article.addEventListener(
    "click",
    (event) => {
      if (event.target instanceof Element && event.target.closest(`[${editorBlock}] a[href^="#"]`))
        event.preventDefault()
    },
    { signal },
  )

  return {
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
      for (const region of regions) {
        if (region.kind === "body") {
          region.start.remove()
          region.end.remove()
        }
      }
      for (const { node, anchor } of wrappedHeadings) {
        if (!article.contains(node)) continue
        anchor.replaceChildren(...Array.from(node.childNodes))
        node.append(anchor)
      }
      for (const node of article.querySelectorAll(
        `[${editorField}], [${editorBlock}], [${editorHeadingLink}]`,
      )) {
        node.removeAttribute(editorField)
        node.removeAttribute(editorBlock)
        node.removeAttribute(editorHeadingLink)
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
