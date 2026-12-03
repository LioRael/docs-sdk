import { DocsError, resolveOrder } from "@docs-sdk-dev/core"

export function moveOrder(
  ids: string[],
  order: readonly string[],
  section: string,
  before: string,
  file: string,
) {
  const current = resolveOrder(ids, order, file)
  for (const id of [section, before]) {
    if (!ids.includes(id))
      throw new DocsError("DOCS_SECTION_UNKNOWN", `Unknown section ${id}.`, {
        source: file,
        section: id,
      })
  }
  if (section === before) return current
  const next = current.filter((id) => id !== section)
  next.splice(next.indexOf(before), 0, section)
  return next
}

// Update only the top-level order. Reuse the original separators and string spelling when complete.
export function writeOrder(text: string, next: string[], field: "order" | "pages" = "order") {
  const tokens = [...text.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]:,]|[^\s{}\[\]:,"]+/g)]
  let depth = 0
  for (const [index, token] of tokens.entries()) {
    const value = token[0]
    if (
      depth === 1 &&
      value.startsWith('"') &&
      JSON.parse(value) === field &&
      tokens[index + 1]?.[0] === ":"
    ) {
      const start = tokens[index + 2]!.index!
      const end = tokens.find((item, position) => position > index + 2 && item[0] === "]")!.index!
      const original = text.slice(start + 1, end)
      const pattern = /"(?:[^"\\]|\\.)*"/g
      const known = new Map(
        [...original.matchAll(pattern)].map(([item]) => [JSON.parse(item), item]),
      )
      let cursor = 0
      const separator = original.match(/",([\t \r\n]*)"/)?.[1] ?? " "
      const updated =
        known.size === next.length &&
        next.every((id) => known.has(id)) &&
        [...original.matchAll(pattern)].length === next.length
          ? original.replace(pattern, () => known.get(next[cursor++]!)!)
          : next.map((id) => known.get(id) ?? JSON.stringify(id)).join("," + separator)
      return text.slice(0, start + 1) + updated + text.slice(end)
    }
    if (value === "{" || value === "[") depth++
    if (value === "}" || value === "]") depth--
  }
  const position = text.indexOf("{") + 1
  const hasProperties = tokens[1]?.[0] !== "}"
  const newline = text.includes("\r\n") ? "\r\n" : "\n"
  const indent = text.match(/\r?\n([\t ]+)"/)?.[1] ?? "  "
  const order = "[" + next.map((id) => JSON.stringify(id)).join(", ") + "]"
  return (
    text.slice(0, position) +
    (text.includes("\n") ? newline + indent : "") +
    JSON.stringify(field) +
    ": " +
    order +
    (hasProperties ? "," : "") +
    text.slice(position)
  )
}
