export const listAttribute = "data-docs-editor-list"
const blockSelector = `.prose > :is(p, h2, h3, h4, h5, h6, [${listAttribute}])`

export function listMarker(prefix: string) {
  if (/^[-+*]$/.test(prefix)) return { tag: "ul", marker: prefix + " " }
  const match = /^(0|[1-9]\d{0,8})([.)])$/.exec(prefix)
  if (!match) return
  return {
    tag: "ol",
    marker: prefix + " ",
    numbering: { start: Number(match[1]), suffix: match[2] + " " },
  }
}

export function proseBlock(node: Node | null) {
  return (node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>(blockSelector)
}

// Only a typed space completes a pair. Keep literal paste, escaped markers,
// links, code and unfinished spans under native editing.
export function inlineInput(event: InputEvent, edit: Range) {
  const { startContainer: node, startOffset: end } = edit
  if (
    !edit.collapsed ||
    event.isComposing ||
    !event.cancelable ||
    event.inputType !== "insertText" ||
    event.data !== " " ||
    !(node instanceof Text) ||
    (node.data[end - 1] !== "*" && node.data[end - 1] !== "`")
  )
    return
  // Chromium may wrap the plain text after a mark in a span with the prose color.
  let parent = node.parentElement
  while (parent?.matches("span[style]") && parent.attributes.length === 1)
    parent = parent.parentElement
  if (!parent?.matches(".prose > p")) return
  const left = node.data.slice(0, end)
  const match = /(?:^|\s)(\*\*|\*|`)([^*`\r\n]+)\1$/u.exec(left)
  if (!match) return
  const mark = match[1]!
  const value = match[2]!
  if (value.trim() !== value || value.includes("\\")) return
  const start = end - value.length - 2 * mark.length
  if (start === 0 && node.previousSibling) return
  const tag = mark === "`" ? "code" : mark === "**" ? "strong" : "em"
  const inline = node.ownerDocument.createElement(tag)
  inline.textContent = value
  const surface = parent.closest<HTMLElement>("[data-docs-editor-surface]")
  return (selection: Selection) => {
    selection.setBaseAndExtent(node, start, node, end)
    // Chromium copies inherited caret ink into inserted HTML. Keep it out of
    // the content and restore the host style before the browser can paint.
    const caret = surface?.style.caretColor
    const priority = surface?.style.getPropertyPriority("caret-color")
    try {
      surface?.style.setProperty("caret-color", "auto", "important")
      // Leave the caret outside the mark, in the same native history entry.
      const html = inline.outerHTML + "&nbsp;"
      const inserted = node.ownerDocument.execCommand("insertHTML", false, html)
      if (!inserted) selection.collapse(node, end)
      return inserted
    } finally {
      if (caret) surface?.style.setProperty("caret-color", caret, priority)
      else surface?.style.removeProperty("caret-color")
    }
  }
}

export function draftList(node: Node) {
  const element = node instanceof Element ? node : node.parentElement
  return element?.closest<HTMLElement>(`[${listAttribute}]`)
}

// A native list exit otherwise produces a generic DIV which cannot be formatted
// or turned into the next heading. Restore the host's setting immediately.
export function exitList(doc: Document) {
  const separator = doc.queryCommandValue("defaultParagraphSeparator")
  try {
    doc.execCommand("defaultParagraphSeparator", false, "p")
    const inserted = doc.execCommand("insertParagraph")
    const block = proseBlock(doc.getSelection()?.focusNode ?? null)
    if (inserted && block?.localName === "p") {
      block.setAttribute("data-docs-editor-block", "")
      block.setAttribute("data-docs-editor-field", "paragraph")
    }
    return inserted
  } finally {
    doc.execCommand("defaultParagraphSeparator", false, separator || "div")
  }
}

// The page owns H1. A single hash starts the first available section level.
// Never reinterpret a paste, a rich run, a composition or a literal in code.
export function blockInput(event: InputEvent, edit: Range, lists: boolean) {
  const space = event.inputType === "insertText" && event.data === " "
  const enter = event.inputType === "insertParagraph"
  if (!space && !enter && event.inputType !== "deleteContentBackward") return
  if (!edit.collapsed || event.isComposing || !event.cancelable) return
  const block = proseBlock(edit.startContainer)
  if (!block || (!space && !block.tagName.startsWith("H"))) return
  if (
    block.childElementCount &&
    !(block.childElementCount === 1 && block.lastChild instanceof HTMLBRElement)
  )
    return
  if (space && edit.startContainer instanceof Text && edit.startOffset > 10) return
  const before = edit.cloneRange()
  before.setStart(block, 0)
  const prefix = before.toString()
  if (enter && block.textContent) {
    // A native break after a heading yields an untyped DIV in Chromium.
    // Start a real paragraph so the next line can itself become a heading.
    if (prefix && prefix !== block.textContent) return
    return { block, before, tag: "break", prefix }
  }
  if (lists && space && block.localName === "p") {
    const list = listMarker(prefix)
    if (list) return { block, before, tag: list.tag, prefix, list }
  }
  if (space ? !/^#{1,6}$/.test(prefix) : prefix !== "") return
  const tag = space ? "h" + Math.max(2, prefix.length) : "p"
  return { block, before, tag, prefix }
}

function place(selection: Selection, block: HTMLElement, offset: number) {
  const line = block.hasAttribute(listAttribute) ? block.firstElementChild : block
  if (!line) return
  if (line.firstChild instanceof Text && offset <= line.firstChild.length)
    selection.collapse(line.firstChild, offset)
  else if (!offset) selection.collapse(line, 0)
}

// Native insertHTML remembers the whole selection it replaced. Undo must
// return the writer to the prefix, not leave the entire paragraph selected.
const conversions = new WeakMap<HTMLElement, { original: HTMLElement; offset: number }>()

export function blockHistory(selection: Selection | null) {
  const prior = proseBlock(selection?.focusNode ?? null)
  if (!selection || !prior) return
  return () => {
    if (prior.isConnected) return
    const block = proseBlock(selection.focusNode)
    if (!block) return
    const undo = conversions.get(prior)
    const offset =
      undo?.original === block
        ? undo.offset
        : conversions.get(block)?.original === prior
          ? 0
          : undefined
    if (offset === undefined) return
    place(selection, block, offset)
  }
}

/** Use one native undo transaction, keeping the region bookmarks outside the replaced block. */
export function replaceBlock(
  change: NonNullable<ReturnType<typeof blockInput>>,
  selection: Selection,
) {
  const { block, before, tag, prefix } = change
  const doc = block.ownerDocument
  if (tag === "break")
    return doc.execCommand(
      "insertHTML",
      false,
      '<p data-docs-editor-block="" data-docs-editor-field="paragraph"><br></p>',
    )
  if (block.localName === tag) {
    selection.removeAllRanges()
    selection.addRange(before)
    return doc.execCommand("delete")
  }
  const id = block.getAttribute("data-docs-editor-block") ?? ""
  if (tag === "p") {
    // insertHTML would nest a paragraph inside the heading. formatBlock
    // needs an ordinary block box, even when the theme lays out H2 as flex.
    const display = block.style.display
    block.style.display = "block"
    try {
      if (!doc.execCommand("formatBlock", false, "p")) return false
      const paragraph = proseBlock(selection.focusNode)
      if (paragraph?.localName !== "p") return false
      paragraph.setAttribute("data-docs-editor-block", id)
      paragraph.setAttribute("data-docs-editor-field", "paragraph")
      return true
    } finally {
      block.style.display = display
    }
  }
  const next = doc.createElement(tag)
  next.setAttribute("data-docs-editor-block", id)
  const line = change.list ? doc.createElement("li") : next
  if (change.list) {
    next.setAttribute(listAttribute, prefix)
    if (change.list.numbering) next.setAttribute("start", String(change.list.numbering.start))
    line.setAttribute("data-docs-editor-field", "list-item")
    next.append(line)
  } else {
    next.setAttribute("data-docs-editor-field", "heading")
    if (block.id) next.id = block.id
    next.setAttribute("data-docs-editor-heading-link", "")
  }
  const text = block.textContent.slice(prefix.length).replace(/\r?\n/g, " ")
  if (text) line.textContent = text
  else line.append(doc.createElement("br"))
  const saved = selection.getRangeAt(0).cloneRange()
  selection.selectAllChildren(block)
  if (!doc.execCommand("insertHTML", false, next.outerHTML)) {
    selection.removeAllRanges()
    selection.addRange(saved)
    return false
  }
  const inserted = proseBlock(selection.focusNode)
  if (inserted?.localName === tag) {
    conversions.set(inserted, { original: block, offset: prefix.length })
    place(selection, inserted, 0)
  }
  return true
}
