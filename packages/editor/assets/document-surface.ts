// Framework-neutral browser adapter. The editable root owns native selection,
// history and composition; these spans only determine which source a draft may replace.
type Span = readonly [number, number]
type ProseTarget = { line: number; range: Span; blockRange: Span; depth?: number; value: string }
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

type Block = { node: HTMLElement; target: ProseTarget; id: string }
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
    if (
      text.children.length ||
      (headingLink && node.children.length !== 1) ||
      target.depth !== depth ||
      target.value !== text.textContent
    )
      continue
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
  const result: { id: string | null; depth?: number; value: string }[] = []
  function visit(parent: ParentNode) {
    for (const child of parent.childNodes) {
      if (child.nodeType === 8 || (child.nodeType === 3 && !child.textContent?.trim())) continue
      if (!(child instanceof Element)) throw new Error(markupMessage)
      if (child.matches("section, .prose")) {
        visit(child)
        continue
      }
      if (!child.matches("p, h2, h3, h4, h5, h6, div")) throw new Error(markupMessage)
      const inline = Array.from(child.children)
      if (
        inline.some(
          (el) =>
            !(
              el.matches("br") ||
              // Chromium may insert a text-only span with inline style when
              // joining differently painted paragraphs. It isn't source markup.
              (el.matches("span[style]") && el.attributes.length === 1 && !el.children.length) ||
              (child.matches("h2,h3,h4,h5,h6") && el.matches('a[href^="#"]') && !el.children.length)
            ),
        )
      )
        throw new Error(markupMessage)
      // A single trailing BR is the browser's placeholder for an empty line.
      if (inline.some((el) => el.matches("br") && el !== child.lastChild))
        throw new Error(markupMessage)
      if (/[\r\n]/.test(child.textContent)) throw new Error(markupMessage)
      result.push({
        id: child.getAttribute(editorBlock),
        depth: child.tagName.startsWith("H") ? Number(child.tagName.slice(1)) : undefined,
        value: dataText(child.textContent),
      })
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
  const originals = new Map(
    region.blocks.map((block, index) => [block.id, { ...block.target, index }]),
  )
  const seen = new Set<string>()
  const eol = source.source.includes("\r\n") ? "\r\n" : "\n"
  const result: string[] = []
  let previous: ReturnType<typeof originals.get>
  for (const block of blocks) {
    if (!block.value) continue
    const original = block.id && !seen.has(block.id) ? originals.get(block.id) : undefined
    if (block.id) seen.add(block.id)
    const compatible = original?.depth === block.depth && original
    const value =
      compatible && compatible.value === block.value
        ? source.source.slice(...compatible.range)
        : literal(block.value)
    const prefix = compatible
      ? source.source.slice(compatible.blockRange[0], compatible.range[0])
      : block.depth
        ? "#".repeat(block.depth) + " "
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
  let title: HTMLElement | undefined
  for (const key of ["title", "description"] as const) {
    const target = source[key]
    if (!target) continue
    const node = matches(article, key, target)
    if (!node) continue
    if (key === "title") title = node
    node.setAttribute(editorField, key)
    nodes.add(node)
    regions.push({ kind: "field", node, target })
  }
  for (const blocks of bodyPlan(article, source)) {
    const first = blocks[0]!.node
    const last = blocks.at(-1)!.node
    const start = doc.createComment("docs editor start")
    const end = doc.createComment("docs editor end")
    first.before(start)
    last.after(end)
    for (const { id, node, target } of blocks) {
      node.setAttribute(editorBlock, id)
      node.setAttribute(editorField, target.depth ? "heading" : "paragraph")
      nodes.add(node)
      if (!target.depth) continue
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
