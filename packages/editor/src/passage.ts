import { editorLink, markupMessage, readInline, type BoundLink } from "./inline-markdown.ts"

export type Run = {
  block: number
  mark: "plain" | "strong" | "emphasis" | "delete" | "inlineCode" | "link" | "heading"
  text: string
}
const tags = {
  strong: "strong",
  emphasis: "em",
  delete: "del",
  inlineCode: "code",
  link: "a",
} as const
const block = "data-docs-editor-block"
function blockId(node: Element) {
  return (
    node.getAttribute(block) ??
    (node.matches('h1[data-docs-editor-field="title"]') ? "title" : null)
  )
}

function offset(node: Element, range: Range, start: boolean) {
  const prefix = node.ownerDocument.createRange()
  prefix.selectNodeContents(node)
  if (start) prefix.setEnd(range.startContainer, range.startOffset)
  else prefix.setEnd(range.endContainer, range.endOffset)
  return prefix.toString().length
}

export function capturePassage(
  article: HTMLElement,
  nodes: Element[],
  range: Range,
  links: ReadonlyMap<string, BoundLink>,
  busy: () => boolean,
  draft: (replacements?: Map<string, Element>) => string,
  command: (run: () => boolean) => boolean,
  invalidate: () => void,
) {
  const doc = article.ownerDocument
  const heading = nodes[0]!.matches("h1,h2,h3,h4,h5,h6")
  const selected: Run[] = []
  const targets = nodes.map((node, index) => {
    const id = blockId(node)
    if (
      !id ||
      !node.isConnected ||
      node.closest('[contenteditable="false"]') ||
      node.querySelector("br") ||
      !article.contains(node)
    )
      throw new Error(markupMessage)
    const parts = readInline(node, false, heading, links)
    const start = !range.collapsed && index === 0 ? offset(node, range, true) : 0
    const end =
      !range.collapsed && index === nodes.length - 1
        ? offset(node, range, false)
        : node.textContent.length
    let cursor = 0
    const slices = parts.map(({ value, mark, linkId }) => {
      if (mark === "break") throw new Error(markupMessage)
      const from = Math.max(0, start - cursor)
      const to = Math.min(value.length, end - cursor)
      cursor += value.length
      const text = value.slice(from, Math.max(from, to))
      const key = selected.length
      if (!text.trim()) return { value, mark, linkId }
      selected.push({ block: index + 1, mark: heading ? "heading" : (mark ?? "plain"), text })
      return { value, mark, linkId, edit: { key, from, to } }
    })
    return { node, id, slices }
  })
  if (
    !selected.length ||
    selected.length > 48 ||
    selected.reduce((n, r) => n + r.text.length, 0) > 8000
  )
    throw new Error("Select a shorter passage with editable text.")
  const first = nodes[0]!
  const last = nodes.at(-1)!
  let expired = false
  function changed(records: MutationRecord[]) {
    return records.some(
      (record) =>
        record.target !== first.parentNode ||
        Array.from(record.removedNodes).some((removed) =>
          nodes.some((node) => removed.contains(node)),
        ) ||
        nodes.some((node, i) => i > 0 && nodes[i - 1]!.nextElementSibling !== node),
    )
  }
  const observer = new MutationObserver((records) => {
    if (!changed(records)) return
    expired = true
    invalidate()
  })
  observer.observe(first.parentNode!, { childList: true })
  for (const node of nodes)
    observer.observe(node, { subtree: true, characterData: true, childList: true })
  function check() {
    if (changed(observer.takeRecords())) expired = true
    if (
      expired ||
      busy() ||
      targets.some(
        ({ node, id }, i) =>
          !article.contains(node) ||
          blockId(node) !== id ||
          (i > 0 && nodes[i - 1]!.nextElementSibling !== node),
      )
    )
      throw new Error("The passage changed. Select it again.")
  }
  function apply(next: readonly Run[]) {
    check()
    if (next.length !== selected.length) throw new Error(markupMessage)
    const replacements = new Map<string, Element>()
    for (const { id, node, slices } of targets) {
      const line = doc.createElement(node.localName)
      line.setAttribute(block, id)
      line.setAttribute("data-docs-editor-field", heading ? "heading" : "paragraph")
      const stamp = node.getAttribute("data-docs-editor-source")
      if (stamp) line.setAttribute("data-docs-editor-source", stamp)
      function append(text: string, mark: Run["mark"], linkId?: string) {
        if (!text) return
        if (mark === "plain" || mark === "heading") return line.append(text)
        const element = doc.createElement(tags[mark])
        if (linkId) {
          element.setAttribute(editorLink, linkId)
          const title = links.get(linkId)?.element.getAttribute("title")
          if (title !== null && title !== undefined) element.setAttribute("title", title)
        }
        element.textContent = text
        line.append(element)
      }
      for (const { value, mark, linkId, edit } of slices) {
        if (!edit) {
          append(value, mark ?? "plain", linkId)
          continue
        }
        const { key, from, to } = edit
        const original = selected[key]!
        const updated = next[key]!
        if (original.mark === updated.mark) {
          append(value.slice(0, from) + updated.text + value.slice(to), original.mark, linkId)
        } else {
          if (
            heading ||
            linkId ||
            mark === "inlineCode" ||
            !["strong", "emphasis", "delete", "plain"].includes(updated.mark)
          )
            throw new Error(markupMessage)
          append(value.slice(0, from), original.mark)
          append(updated.text, updated.mark)
          append(value.slice(to), original.mark)
        }
      }
      if (replacements.has(id)) throw new Error(markupMessage)
      replacements.set(id, line)
    }
    const expected = draft(replacements)
    if (expected === draft()) throw new Error("No changes.")
    article.focus({ preventScroll: true })
    check()
    const selection = doc.getSelection()
    if (!selection) throw new Error(markupMessage)
    selection.setBaseAndExtent(first, 0, last, last.childNodes.length)
    const lines = [...replacements.values()]
    const html =
      lines.length === 1 ? lines[0]!.innerHTML : lines.map((line) => line.outerHTML).join("")
    if (!command(() => doc.execCommand("insertHTML", false, html))) return false
    try {
      if (draft() !== expected) throw new Error(markupMessage)
    } catch (error) {
      command(() => doc.execCommand("undo"))
      throw error
    }
    return true
  }
  return {
    selected,
    apply,
    dispose() {
      expired = true
      observer.disconnect()
    },
  }
}
