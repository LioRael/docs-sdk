import { literal } from "./inline-markdown.ts"

export type TextTarget = {
  node: HTMLElement
  range: readonly [number, number]
  syntax?: "yaml" | "heading" | "list"
}

// Locate changes against the original source, not the displayed label. The
// final serializer check also rejects changes in protected lines or markup.
function replacements(original: string, candidate: string, targets: TextTarget[]) {
  const edits: { node: HTMLElement; value: string; children: ChildNode[] }[] = []
  let offset = 0
  let shift = 0
  for (const {
    node,
    range: [start, end],
    syntax,
  } of targets.sort((a, b) => a.range[0] - b.range[0])) {
    if (start < offset || node.childElementCount || !node.isConnected) continue
    if (
      candidate.startsWith(original.slice(start, end), start + shift) &&
      original[end] === candidate[end + shift]
    )
      continue
    const lineEnd = original.indexOf("\n", end)
    const nextEnd = candidate.indexOf("\n", start + shift)
    const suffix = original.slice(end, lineEnd === -1 ? original.length : lineEnd)
    const to = (nextEnd === -1 ? candidate.length : nextEnd) - suffix.length
    if (to < start + shift || !candidate.startsWith(suffix, to)) return
    let value = candidate.slice(start + shift, to)
    if (syntax === "yaml") {
      const decoded: unknown = JSON.parse(value)
      if (typeof decoded !== "string") return
      value = decoded
    } else if (syntax !== "heading") {
      const decoded = value.replace(/\\([^\w\s])/g, "$1")
      if (literal(decoded) === value) value = decoded
    }
    if (!value.trim() || /[\r\n]/.test(value)) return
    edits.push({ node, value, children: [...node.childNodes] })
    offset = end
    shift = to - end
  }
  return edits
}

export function restoreTextDraft(
  article: HTMLElement,
  original: string,
  candidate: string,
  targets: TextTarget[],
  serialize: () => string,
) {
  const doc = article.ownerDocument
  const selection = doc.getSelection()
  if (!selection) return false
  let edits: ReturnType<typeof replacements>
  try {
    edits = replacements(original, candidate, targets)
    if (!edits?.length) return false
    // Never insert HTML from storage. Test all changes as text before touching
    // native history and put back the actual nodes, including text bookmarks.
    for (const { node, value } of edits) node.textContent = value
    if (serialize() !== candidate) return false
  } catch {
    return false
  } finally {
    if (edits) for (const { node, children } of edits) node.replaceChildren(...children)
  }
  article.focus({ preventScroll: true })
  let inserted = 0
  try {
    for (const { node, value } of edits) {
      selection.selectAllChildren(node)
      if (!doc.execCommand("insertText", false, value)) break
      inserted++
    }
    if (inserted === edits.length && serialize() === candidate) {
      edits.at(-1)!.node.scrollIntoView({ block: "nearest" })
      return true
    }
  } catch {
    // A browser may normalize the text or decline an edit mid-replay.
  }
  // Stop as soon as we reach the unchanged page. Browsers can coalesce edits.
  while (inserted-- > 0 && doc.execCommand("undo")) {
    try {
      if (serialize() === original) break
    } catch {
      // The next history entry can still contain the original nodes.
    }
  }
  return false
}
