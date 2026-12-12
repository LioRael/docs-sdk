import type { Code, Heading, Link, List, Paragraph } from "mdast"

/** The bytes after a simple literal link label, including its unchanged destination. */
function editorialLinkSuffix(body: string, link: Link) {
  const child = link.children[0]
  const start = link.position?.start.offset
  const end = link.position?.end.offset
  const labelEnd = child?.position?.end.offset
  if (
    link.children.length !== 1 ||
    child?.type !== "text" ||
    start === undefined ||
    end === undefined ||
    labelEnd === undefined ||
    child.position?.start.offset !== start + 1 ||
    body[start] !== "["
  )
    return
  const suffix = body.slice(labelEnd, end)
  if (suffix.startsWith("](") && suffix.endsWith(")")) return suffix
}

/** Match existing, single-line literal list labels, never list structure. */
export function literalListLabels(source: string, list: List) {
  return list.children.flatMap((item) => {
    const paragraph = item.children[0]
    const start = item.position?.start
    if (
      item.checked != null ||
      item.children.length !== 1 ||
      paragraph?.type !== "paragraph" ||
      paragraph.children.length !== 1 ||
      start?.offset === undefined
    )
      return []
    const label = paragraph.children[0]
    const from = label?.position?.start.offset
    const to = label?.position?.end.offset
    if (label?.type !== "text" || from === undefined || to === undefined || !label.value.trim())
      return []
    if (
      !/^(?:[-+*]|\d{1,9}[.)])[ \t]+$/.test(source.slice(start.offset, from)) ||
      /[\r\n]|(?:^|[^\\])(?:\\\\)*[{}]/.test(source.slice(from, to))
    )
      return []
    return [{ start, range: [from, to] as const, value: label.value }]
  })
}

/** Only a complete top-level literal fence can be edited as its displayed code. */
export function editorialFence(body: string, block: Code) {
  const start = block.position?.start
  const end = block.position?.end.offset
  if (
    start?.column !== 1 ||
    start.offset === undefined ||
    end === undefined ||
    /^(?:mermaid|math)$/i.test(block.lang ?? "") ||
    (block.meta && !/^title=(?:"[^"]*"|'[^']*'|[^\s"']+)$/.test(block.meta))
  )
    return
  const raw = body.slice(start.offset, end)
  const opening = /^(`{3,}|~{3,})[^\r\n]*\r?\n/.exec(raw)
  const closing = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(raw.slice(raw.lastIndexOf("\n") + 1))
  if (!opening || !closing || !closing[1]!.startsWith(opening[1]!)) return
  const value = block.value.replace(/\r\n/g, "\n")
  const contents = raw.slice(opening[0].length, -closing[0].length).replace(/\r\n/g, "\n")
  if (contents !== (value ? value + "\n" : "")) return
  return { start: start.offset, end, line: start.line, value }
}

type EditorialInline = {
  value: string
  mark?: "strong" | "emphasis" | "link" | "break" | "inlineCode"
  raw: string
  linkSuffix?: string
}

/** The renderer and Workbench must agree on exactly which authored nodes can be edited. */
export function editorialProse(body: string, block: Paragraph | Heading, mdx: boolean) {
  const start = block.children[0]?.position?.start.offset
  const end = block.children.at(-1)?.position?.end.offset
  const position = block.position
  if (
    start === undefined ||
    end === undefined ||
    position?.start.offset === undefined ||
    position.end.offset === undefined
  )
    return
  if (
    block.type === "heading" &&
    (block.depth < 2 || !/^#{2,6}[ \t]+$/.test(body.slice(position.start.offset, start)))
  )
    return
  const inline: EditorialInline[] = []
  for (const [index, child] of block.children.entries()) {
    const from = child.position?.start.offset
    const to = child.position?.end.offset
    if (from === undefined || to === undefined) return
    const raw = body.slice(from, to)
    if (block.type === "paragraph" && child.type === "inlineCode") {
      if (/[\r\n]/.test(raw) || !child.value.trim()) return
      inline.push({ value: child.value, mark: "inlineCode", raw })
      continue
    }
    // A binding can render the same text as an authored label. Never edit its projection.
    if (/(?:^|[^\\])(?:\\\\)*[{}]/.test(raw)) return
    if (child.type === "text") {
      inline.push({ value: child.value.replace(/\r\n/g, "\n"), raw })
      continue
    }
    if (block.type !== "paragraph") return
    if (child.type === "break") {
      if (
        mdx ||
        block.children[index - 1]?.type !== "text" ||
        block.children[index + 1]?.type !== "text"
      )
        return
      inline.push({ value: "\n", mark: "break", raw })
      continue
    }
    if (child.type !== "strong" && child.type !== "emphasis" && child.type !== "link") return
    const label = child.children[0]
    if (child.children.length !== 1 || label?.type !== "text" || /[\r\n]/.test(raw)) return
    const linkSuffix = child.type === "link" ? editorialLinkSuffix(body, child) : undefined
    if (child.type === "link" && !linkSuffix) return
    inline.push({ value: label.value, mark: child.type, raw, ...(linkSuffix && { linkSuffix }) })
  }
  const value = inline.map((part) => part.value).join("")
  if (!value.trim()) return
  return {
    start,
    end,
    blockStart: position.start.offset,
    blockEnd: position.end.offset,
    line: position.start.line,
    value,
    inline,
  }
}
