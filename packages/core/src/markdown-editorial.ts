import type { Link } from "mdast"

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
