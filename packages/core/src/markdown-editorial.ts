import type { Link, List } from "mdast"

/** The bytes after a simple literal link label, including its unchanged destination. */
export function editorialLinkSuffix(body: string, link: Link) {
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
