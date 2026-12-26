import { draftFence } from "./fenced-code.ts"

export const listAttribute = "data-docs-editor-list"
const blockSelector = `.prose > :is(p, h2, h3, h4, h5, h6, blockquote[data-docs-editor-block], pre[data-docs-editor-fence], [${listAttribute}])`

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

// Give Chromium a real caret stop outside the closing mark. A space inside
// the temporary span keeps insertHTML from dropping a trailing code element.
// The stop contains no text, never reaches the draft and retires on input.
const stopAttribute = "data-docs-editor-stop"
export const inlineAnchor = "\u200b"

// Blink copies computed colors and the editor's caret paint into insertHTML,
// then replays them on Redo. Keep its spans intact for native history, but
// let the theme style the text and the source-backed code marks again.
export function restoreParagraphPaint(line: Element) {
  for (const code of line.querySelectorAll("code[style]")) code.removeAttribute("style")
  for (const span of line.querySelectorAll<HTMLElement>(":scope > span[style]")) {
    if (span.attributes.length === 1) span.style.cssText = "color: inherit"
  }
}

export function mountInlineHistory(article: HTMLElement, signal: AbortSignal) {
  const doc = article.ownerDocument
  let stop: HTMLElement | undefined
  let redo: HTMLElement | undefined
  function leave(edge: HTMLElement, anchor = false) {
    edge.removeAttribute("style")
    if (edge.previousElementSibling?.matches("strong, em, del, code"))
      edge.previousElementSibling.removeAttribute("style")
    if (
      anchor &&
      edge.textContent &&
      edge.textContent !== inlineAnchor &&
      edge.textContent !== "\u00a0"
    ) {
      const text = edge.firstChild
      if (text instanceof Text)
        doc.getSelection()?.collapse(text, text.data.startsWith(inlineAnchor) ? 1 : 0)
      else doc.getSelection()?.collapse(edge, 0)
      return
    }
    if (
      anchor &&
      !edge.nextSibling &&
      (!edge.textContent || edge.textContent === inlineAnchor || edge.textContent === "\u00a0")
    ) {
      // Safari otherwise inserts in the next paragraph when leaving a mark at
      // the end of a line. The zero-width run keeps the native caret here.
      edge.textContent = inlineAnchor
      edge.removeAttribute("contenteditable")
      doc.getSelection()?.collapse(edge.firstChild, 1)
      stop = edge
      return
    }
    edge.textContent = ""
    edge.contentEditable = "false"
    const point = doc.createRange()
    point.setStartAfter(edge)
    doc.getSelection()?.collapse(point.startContainer, point.startOffset)
    stop = edge
  }
  article.addEventListener(
    "input",
    (event) => {
      if (event.inputType === "historyRedo" && redo?.isConnected) {
        leave(redo)
        redo = undefined
        return
      }
      redo = event.inputType === "historyUndo" && stop && !stop.isConnected ? stop : undefined
      if (stop) {
        stop.removeAttribute("contenteditable")
        stop = undefined
      }
      if (event.inputType !== "historyUndo" && event.inputType !== "historyRedo") return
      const selection = doc.getSelection()
      if (!selection?.rangeCount) return
      const range = selection.getRangeAt(0)
      const parent =
        range.startContainer instanceof Element
          ? range.startContainer
          : range.startContainer.parentElement
      const line = parent?.closest("p, li, blockquote, h2, h3, h4, h5, h6")
      if (!line) return
      if (line.matches('p[data-docs-editor-field="paragraph"]')) restoreParagraphPaint(line)
      if (
        event.inputType === "historyUndo" &&
        !range.collapsed &&
        (inlinePattern.test(range.toString()) ||
          codePattern.test(range.toString()) ||
          /^[,.:;!?"']$/.test(range.toString()))
      )
        selection.collapseToEnd()
    },
    { signal },
  )
  return leave
}

const inlinePattern =
  /(?:^|\s|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}])(\*\*|\*|__|_|~~)([^*_\x60~\r\n]+)\1$/u
const codePattern =
  /(?:^|\s|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}])(\x60)([^\x60\r\n]+)\1$/u

// Match only a typed closing delimiter in a plain prose run. Paste,
// composition, links, inline code and escaped markers stay literal.
export function inlineInput(event: InputEvent, edit: Range, leave: (edge: HTMLElement) => void) {
  const { startContainer: node, startOffset: end } = edit
  const key = event.data
  if (
    !edit.collapsed ||
    event.isComposing ||
    !event.cancelable ||
    event.inputType !== "insertText" ||
    !key ||
    !/^[*_\x60~]$/.test(key) ||
    !(node instanceof Text)
  )
    return
  const run = inlineRun(node, end, key)
  return run && commitInline(run, leave)
}

export function inlineCompletion(node: Text, end: number) {
  for (const closer of ["**", "__", "~~", "*", "_", "`"]) {
    const run = inlineRun(node, end, closer)
    if (run) return run
  }
}

function inlineRun(node: Text, end: number, closer: string) {
  let parent = node.parentElement
  while (
    parent?.matches(`span[${stopAttribute}]`) ||
    (parent?.matches("span[style]") && parent.attributes.length === 1)
  )
    parent = parent.parentElement
  if (!parent?.matches(".prose > p, .prose > blockquote[data-docs-editor-block]")) return
  const match = (closer === "`" ? codePattern : inlinePattern).exec(
    node.data.slice(0, end) + closer,
  )
  if (!match) return
  const mark = match[1]!
  const value = match[2]!
  if (value.trim() !== value || value.includes("\\")) return
  const start = end + closer.length - value.length - 2 * mark.length
  if (start < 0 || (start === 0 && node.previousSibling)) return
  return { node, start, end, mark, value, closer, parent }
}

export function commitInline(
  { node, start, mark, value, closer, parent }: NonNullable<ReturnType<typeof inlineRun>>,
  leave: (edge: HTMLElement) => void,
) {
  const tag = mark === "\x60" ? "code" : mark === "~~" ? "del" : mark.length === 2 ? "strong" : "em"
  const doc = node.ownerDocument
  const inline = doc.createElement(tag)
  inline.textContent = value
  const surface = parent.closest<HTMLElement>("[data-docs-editor-surface]")
  return (selection: Selection) => {
    // Commit the literal closer first so one undo removes only the formatting.
    if (!doc.execCommand("insertText", false, closer)) return false
    const tail = selection.focusNode
    if (!tail || !parent.contains(tail) || !node.isConnected || start > node.length) return true
    const replacement = doc.createRange()
    replacement.setStart(node, start)
    replacement.setEnd(tail, selection.focusOffset)
    if (replacement.toString() !== mark + value + mark) return true
    selection.removeAllRanges()
    selection.addRange(replacement)
    const caret = surface?.style.caretColor
    const priority = surface?.style.getPropertyPriority("caret-color")
    try {
      surface?.style.setProperty("caret-color", "auto", "important")
      if (
        !doc.execCommand(
          "insertHTML",
          false,
          inline.outerHTML + "<span data-docs-editor-stop>&nbsp;</span>",
        )
      ) {
        selection.collapseToEnd()
        return true
      }
      const edge = selection.focusNode?.parentElement?.closest<HTMLElement>(
        "span[" + stopAttribute + "]",
      )
      if (edge) leave(edge)
      return true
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
  if (!block || !block.matches("p, h2, h3, h4, h5, h6, blockquote")) return
  if (block.matches("p") && !space && (!lists || !enter)) return
  if (block.matches("blockquote")) {
    if (space) return
    const line = block.querySelector(":scope > p:only-child") ?? block
    const before = edit.cloneRange()
    before.setStart(line, 0)
    const prefix = before.toString()
    if (enter && prefix && prefix === line.textContent)
      return { block, before, tag: "break", prefix }
    if (!prefix && (!enter || !line.textContent)) return { block, before, tag: "p", prefix }
    return
  }
  if (
    block.childElementCount &&
    !(block.childElementCount === 1 && block.lastChild instanceof HTMLBRElement)
  )
    return
  if (space && edit.startContainer instanceof Text && edit.startOffset > 10) return
  const before = edit.cloneRange()
  before.setStart(block, 0)
  const prefix = before.toString()
  if (enter && block.matches("p")) {
    if (prefix !== block.textContent) return
    if (draftFence.test(prefix)) return { block, before, tag: "pre", prefix }
    if (/^(?:---|___|\*\*\*)$/.test(prefix)) return { block, before, tag: "hr", prefix }
    return
  }
  if (enter && block.textContent) {
    // A native break after a heading yields an untyped DIV in Chromium.
    // Start a real paragraph so the next line can itself become a heading.
    if (prefix && prefix !== block.textContent) return
    return { block, before, tag: "break", prefix }
  }
  if (lists && space && block.localName === "p") {
    if (prefix === ">") return { block, before, tag: "blockquote", prefix }
    const list = listMarker(prefix)
    if (list) return { block, before, tag: list.tag, prefix, list }
  }
  if (space ? !/^#{1,6}$/.test(prefix) : prefix !== "") return
  const tag = space ? "h" + Math.max(2, prefix.length) : "p"
  return { block, before, tag, prefix }
}

function place(selection: Selection, block: HTMLElement, offset: number) {
  const line =
    block.hasAttribute(listAttribute) || block.matches("pre") ? block.firstElementChild : block
  if (!line) return
  if (line.firstChild instanceof Text && offset <= line.firstChild.length)
    selection.collapse(line.firstChild, offset)
  else if (!offset) selection.collapse(line, 0)
}

// Native insertHTML remembers the whole selection it replaced. Undo must
// return the writer to the prefix, not leave the entire paragraph selected.
const conversions = new WeakMap<HTMLElement, { original: HTMLElement; offset: number }>()
const quoteBreaks = new WeakMap<HTMLElement, Range>()

export function blockHistory(selection: Selection | null) {
  const prior = proseBlock(selection?.focusNode ?? null)
  if (!selection || !prior) return
  return () => {
    if (prior.isConnected) return
    const block = proseBlock(selection.focusNode)
    if (!block) {
      // Undo of a sibling insertion can put the caret directly on .prose.
      // Resume at the original position in the quote instead.
      const point = quoteBreaks.get(prior)
      if (point?.startContainer.isConnected)
        selection.collapse(point.startContainer, point.startOffset)
      return
    }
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

export function isGecko() {
  return CSS.supports("-moz-appearance", "none")
}

function insertBlock(block: HTMLElement, selection: Selection, html: string) {
  const doc = block.ownerDocument
  selection.selectAllChildren(block)
  if (!isGecko()) return doc.execCommand("insertHTML", false, html)

  // Gecko leaves an empty copy of the block after insertHTML unless the
  // selection starts before its wrapper. That wider range can swallow the
  // adjacent source bookmarks. Keep a zero-width guard there for the command
  // and leave its empty text node in place for native undo and redo.
  const guards: Text[] = []
  for (const side of ["before", "after"] as const) {
    const edge = side === "before" ? block.previousSibling : block.nextSibling
    if (edge instanceof Comment) {
      const guard = doc.createTextNode("")
      block[side](guard)
      guards.push(guard)
    } else if (edge instanceof Text && !edge.data) guards.push(edge)
  }
  try {
    for (const guard of guards) guard.data = "\u2060"
    selection.getRangeAt(0).setStartBefore(block)
    return doc.execCommand("insertHTML", false, html)
  } finally {
    for (const guard of guards) guard.data = ""
  }
}

export function insertProseBreak(block: HTMLElement, selection: Selection) {
  const doc = block.ownerDocument
  const gecko = isGecko()
  // Gecko allows a paragraph inside a blockquote. Leave the quote first.
  const from = gecko && block.matches("blockquote") && selection.getRangeAt(0).cloneRange()
  if (from) {
    const point = doc.createRange()
    point.setStartAfter(block)
    selection.collapse(point.startContainer, point.startOffset)
  }
  // Gecko supplies its own placeholder BR for empty blocks.
  const inserted = doc.execCommand(
    "insertHTML",
    false,
    `<p data-docs-editor-block="" data-docs-editor-field="paragraph">${gecko ? "" : "<br>"}</p>`,
  )
  if (from) {
    const line = proseBlock(selection.focusNode)
    if (inserted && line) quoteBreaks.set(line, from)
    else selection.collapse(from.startContainer, from.startOffset)
  }
  return inserted
}

/** Use one native undo transaction, keeping the region bookmarks outside the replaced block. */
export function replaceBlock(
  change: NonNullable<ReturnType<typeof blockInput>>,
  selection: Selection,
) {
  const { block, before, tag, prefix } = change
  const doc = block.ownerDocument
  if (tag === "break") return insertProseBreak(block, selection)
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
  const line = change.list
    ? doc.createElement("li")
    : tag === "pre"
      ? doc.createElement("code")
      : tag === "hr"
        ? doc.createElement("p")
        : next
  if (change.list) {
    next.setAttribute(listAttribute, prefix)
    if (change.list.numbering) next.setAttribute("start", String(change.list.numbering.start))
    line.setAttribute("data-docs-editor-field", "list-item")
    next.append(line)
  } else if (tag === "pre") {
    next.setAttribute("data-docs-editor-fence", prefix)
    next.setAttribute("data-docs-editor-field", "code")
    next.append(line)
  } else if (tag === "hr") {
    next.setAttribute("data-docs-editor-rule", prefix)
    line.setAttribute("data-docs-editor-block", "")
    line.setAttribute("data-docs-editor-field", "paragraph")
  } else if (tag === "blockquote") {
    next.setAttribute("data-docs-editor-field", "quote")
  } else {
    next.setAttribute("data-docs-editor-field", "heading")
    if (block.id) next.id = block.id
    next.setAttribute("data-docs-editor-heading-link", "")
  }
  const text = block.textContent.slice(prefix.length).replace(/\r?\n/g, " ")
  if (text) line.textContent = text
  else if (!isGecko()) line.append(doc.createElement("br"))
  const saved = selection.getRangeAt(0).cloneRange()
  if (!insertBlock(block, selection, next.outerHTML + (tag === "hr" ? line.outerHTML : ""))) {
    selection.removeAllRanges()
    selection.addRange(saved)
    return false
  }
  const inserted = proseBlock(selection.focusNode)
  if (inserted && inserted.localName === (tag === "hr" ? "p" : tag)) {
    conversions.set(inserted, { original: block, offset: prefix.length })
    place(selection, inserted, 0)
  }
  return true
}
