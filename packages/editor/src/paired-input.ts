const pairs = new Map([
  ["(", ")"],
  ["[", "]"],
  ["{", "}"],
  ['"', '"'],
  ["“", "”"],
  ["‘", "’"],
  ["「", "」"],
  ["『", "』"],
  ["（", "）"],
  ["【", "】"],
  ["《", "》"],
  ["〈", "〉"],
])
const closers = new Set(pairs.values())

// Match only within a line. The offsets are inclusive, in DOM (UTF-16) units.
// Visiting inner pairs first also gives selection expansion its natural order.
export function* textPairs(text: string) {
  const stack: number[] = []
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    const open = stack.at(-1)
    if (char === "\\") i++
    else if (char === "\n" || char === "\r") stack.length = 0
    else if (open !== undefined && pairs.get(text[open]!) === char) {
      stack.pop()
      yield [open, i] as const
    } else if (pairs.has(char)) stack.push(i)
    else if (closers.has(char)) stack.length = 0
  }
}

function pairAt(text: string, index: number) {
  const char = text[index]
  if (!char || !(pairs.has(char) || closers.has(char))) return
  for (const pair of textPairs(text)) {
    if (pair[0] === index || pair[1] === index) return pair
  }
}

const plain = "p, h2, h3, h4, h5, h6, li, blockquote"

function plainLine(start: HTMLElement | null) {
  let line = start
  while (line?.matches("span[data-docs-editor-stop]")) line = line.parentElement
  return line?.matches(plain)
}

export function pairedInput(event: InputEvent, edit: Range, typed = event.data) {
  const key = event.inputType === "insertText" && typed
  if (!event.cancelable || event.isComposing || !key || (!pairs.has(key) && !closers.has(key)))
    return
  const { startContainer: node, startOffset: start, endOffset: end } = edit
  if (node !== edit.endContainer) return
  const line = node instanceof HTMLElement ? node : node.parentElement
  if (!line || !plainLine(line)) return
  // Keep the transaction inside one plain run. Never replace inline markup,
  // code, links or block boundaries with their textContent.
  if (!(node instanceof Text) && (line.textContent || !edit.collapsed || start !== 0)) return
  const text = node.textContent ?? ""
  const left = text.slice(0, start)
  const right = text.slice(end)
  if (left.endsWith("\\")) return
  const doc = line.ownerDocument
  // A literal ')' in a numbered list prefix must not swallow a keystroke.
  if (edit.collapsed && right.startsWith(key) && pairAt(text, start)?.[1] === start) {
    return (selection: Selection) => {
      selection.collapse(node, start + 1)
      return true
    }
  }
  const close = pairs.get(key)
  if (!close || /[\r\n]/.test(text.slice(start, end))) return
  if (
    edit.collapsed &&
    (/^[\p{L}\p{N}\p{M}_]/u.test(right) || (key === '"' && /[\p{L}\p{N}\p{M}_]$/u.test(left)))
  )
    return
  return (selection: Selection) => {
    const backwards = selection.anchorOffset > selection.focusOffset
    if (!doc.execCommand("insertText", false, key + text.slice(start, end) + close)) return false
    // insertText can split a run or create one in an empty paragraph.
    const tail = selection.focusNode
    const to = selection.focusOffset - 1
    const from = to - (end - start)
    if (tail instanceof Text && from > 0 && tail.data[from - 1] === key && tail.data[to] === close)
      selection.setBaseAndExtent(tail, backwards ? to : from, tail, backwards ? from : to)
    return true
  }
}

const highlightName = "docs-editor-pair"

export function mountPairDeletion(
  article: HTMLElement,
  signal: AbortSignal,
  notice: (text: string) => void,
) {
  const doc = article.ownerDocument
  const view = doc.defaultView
  const highlights = view?.CSS.highlights
  let pending: { node: Text; offset: number; key: string; text: string } | undefined

  let restoreCaret: ((action: string) => boolean) | undefined

  function cancel() {
    if (!pending) return
    pending = undefined
    if (highlights) highlights.delete(highlightName)
    else notice("")
  }

  article.addEventListener(
    "keydown",
    (event) => {
      if (!pending) return
      if (
        event.key !== pending.key ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey
      )
        cancel()
      else if (event.repeat) event.preventDefault()
    },
    { signal },
  )
  article.addEventListener(
    "input",
    (event) => {
      cancel()
      if (restoreCaret && !restoreCaret(event.inputType)) restoreCaret = undefined
    },
    { signal },
  )
  for (const type of ["pointerdown", "blur", "compositionstart"])
    article.addEventListener(type, cancel, { signal })
  doc.addEventListener(
    "selectionchange",
    () => {
      if (!pending) return
      const selection = doc.getSelection()
      if (
        !selection?.isCollapsed ||
        selection.focusNode !== pending.node ||
        selection.focusOffset !== pending.offset
      )
        cancel()
    },
    { signal },
  )
  signal.addEventListener("abort", cancel, { once: true })

  return (event: InputEvent, edit: Range) => {
    const backward = event.inputType === "deleteContentBackward"
    if (!backward && event.inputType !== "deleteContentForward") return
    const { startContainer: node, startOffset: offset } = edit
    if (
      !event.cancelable ||
      !edit.collapsed ||
      !(node instanceof Text) ||
      !plainLine(node.parentElement)
    )
      return
    const at = backward ? offset - 1 : offset
    const pair = pairAt(node.data, at)
    if (!pair) return
    const [open, close] = pair
    const key = backward ? "Backspace" : "Delete"
    return (selection: Selection) => {
      const confirmed =
        pending?.node === node &&
        pending.offset === offset &&
        pending.key === key &&
        pending.text === node.data
      cancel()
      if (close > open + 1 && !confirmed) {
        // Paint just the two delimiters, leaving the selection, DOM, source
        // and native edit history unchanged until the next deliberate press.
        pending = { node, offset, key, text: node.data }
        if (view && highlights) {
          const mark = (index: number) => {
            const range = doc.createRange()
            range.setStart(node, index)
            range.setEnd(node, index + 1)
            return range
          }
          highlights.set(highlightName, new view.Highlight(mark(open), mark(close)))
        } else notice("Press " + key + " again to remove both delimiters and keep the text.")
        return true
      }

      const before = node.data
      const inner = before.slice(open + 1, close)
      selection.setBaseAndExtent(node, open, node, close + 1)
      if (!(inner ? doc.execCommand("insertText", false, inner) : doc.execCommand("delete"))) {
        selection.collapse(node, offset)
        return false
      }
      if (
        at === open &&
        selection.focusNode instanceof Text &&
        selection.focusOffset >= inner.length
      )
        selection.collapse(selection.focusNode, selection.focusOffset - inner.length)

      // Native undo selects the whole replacement. A keystroke after undo
      // would overwrite the restored words. Only repair this transaction.
      const after = node.data
      const landing = selection.focusOffset
      restoreCaret = (action) => {
        if (selection.focusNode !== node || !node.isConnected) return false
        if (action === "historyUndo" && node.data === before) selection.collapse(node, offset)
        else if (action === "historyRedo" && node.data === after) selection.collapse(node, landing)
        else return false
        return true
      }
      return true
    }
  }
}
