const blockSelector = ".prose > :is(p, h2, h3, h4, h5, h6)"

export function proseBlock(node: Node | null) {
  return (node instanceof Element ? node : node?.parentElement)?.closest<HTMLElement>(blockSelector)
}

// The page owns H1. A single hash starts the first available section level.
// Never reinterpret a paste, a rich run, a composition or a literal in code.
export function headingInput(event: InputEvent, edit: Range) {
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
  if (space && edit.startContainer instanceof Text && edit.startOffset > 6) return
  const before = edit.cloneRange()
  before.setStart(block, 0)
  const prefix = before.toString()
  if (enter && block.textContent) {
    // A native break after a heading yields an untyped DIV in Chromium.
    // Start a real paragraph so the next line can itself become a heading.
    if (prefix && prefix !== block.textContent) return
    return { block, before, tag: "break", prefix }
  }
  if (space ? !/^#{1,6}$/.test(prefix) : prefix !== "") return
  const tag = space ? "h" + Math.max(2, prefix.length) : "p"
  return { block, before, tag, prefix }
}

// Native insertHTML remembers the whole selection it replaced. Undo must
// return the writer to the prefix, not leave the entire paragraph selected.
const conversions = new WeakMap<HTMLElement, { original: HTMLElement; offset: number }>()

export function headingHistory(selection: Selection | null) {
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
    if (block.firstChild instanceof Text && offset <= block.firstChild.length)
      selection.collapse(block.firstChild, offset)
    else if (!offset) selection.collapse(block, 0)
  }
}

/** Use one native undo transaction, keeping the region bookmarks outside the replaced block. */
export function replaceHeading(
  change: NonNullable<ReturnType<typeof headingInput>>,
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
  next.setAttribute("data-docs-editor-field", "heading")
  if (block.id) next.id = block.id
  next.setAttribute("data-docs-editor-heading-link", "")
  const text = block.textContent.slice(prefix.length).replace(/\r?\n/g, " ")
  if (text) next.textContent = text
  else next.append(doc.createElement("br"))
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
    selection.collapse(inserted.firstChild instanceof Text ? inserted.firstChild : inserted, 0)
  }
  return true
}
