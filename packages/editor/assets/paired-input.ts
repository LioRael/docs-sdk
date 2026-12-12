const pairs = new Map([
  ["(", ")"],
  ["[", "]"],
  ["{", "}"],
  ['"', '"'],
  ["“", "”"],
  ["「", "」"],
  ["（", "）"],
])
const openers = new Map(Array.from(pairs, ([open, close]) => [close, open]))

// A literal ')' in a numbered list prefix must never swallow the user's
// keystroke. Only step over a closer with an unmatched opener to its left.
function matches(left: string, close: string) {
  const open = openers.get(close)
  if (!open) return false
  let depth = 0
  for (let i = 0; i < left.length; i++) {
    const char = left[i]
    if (char === "\\") i++
    else if (char === open) depth++
    else if (char === close && depth) depth--
  }
  return open === close ? depth % 2 === 1 : depth > 0
}

export function pairedInput(event: InputEvent, edit: Range) {
  const key = event.inputType === "insertText" && event.data
  const remove =
    event.inputType === "deleteContentBackward" || event.inputType === "deleteContentForward"
  if (
    !event.cancelable ||
    event.isComposing ||
    (!remove && (!key || (!pairs.has(key) && !openers.has(key))))
  )
    return
  const { startContainer: node, startOffset: start, endOffset: end } = edit
  if (node !== edit.endContainer) return
  const line = node instanceof HTMLElement ? node : node.parentElement
  if (!line?.matches("p, h2, h3, h4, h5, h6, li")) return
  // Keep the transaction inside one plain run. Never replace inline markup,
  // code, links or block boundaries with their textContent.
  if (!(node instanceof Text) && (line.textContent || !edit.collapsed || start !== 0)) return
  const text = node.textContent ?? ""
  const left = text.slice(0, start)
  const right = text.slice(end)
  if (left.endsWith("\\")) return
  const doc = line.ownerDocument
  if (remove) {
    if (!edit.collapsed || !start || !right || pairs.get(left.at(-1)!) !== right[0]) return
    return (selection: Selection) => {
      selection.setBaseAndExtent(node, start - 1, node, start + 1)
      if (doc.execCommand("delete")) return true
      selection.collapse(node, start)
      return false
    }
  }
  if (!key) return
  if (edit.collapsed && right.startsWith(key) && matches(left, key)) {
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
