import { unified } from "unified"
import remarkParse from "remark-parse"
import remarkGfm from "remark-gfm"

const createParser = () => unified().use(remarkParse).use(remarkGfm)
// Query-only browser bundles can discard the compiler and its Markdown grammar.
export const markdownParser = /* @__PURE__ */ createParser()

/** Locate headings in the published Markdown using the compiler's block grammar. */
export function headingPositions(markdown: string) {
  const positions: { line: number; depth: number }[] = []
  function visit(node: ReturnType<typeof markdownParser.parse>["children"][number]) {
    if (node.type === "heading" && node.position) positions.push({ line: node.position.start.line - 1, depth: node.depth })
    else if ("children" in node) node.children.forEach(visit)
  }
  markdownParser.parse(markdown).children.forEach(visit)
  return positions
}

/** Map rendered anchors to whole-line ranges in the exact emitted section text. */
export function headingRanges(markdown: string, section: {
  title?: string
  headings?: readonly unknown[]
  headingIndexes?: { count: number; indexes: number[] }
}, locate = headingPositions): [number, number][] {
  const positions = locate(markdown).slice(section.title ? 1 : 0)
  if (positions.length !== (section.headingIndexes?.count ?? section.headings?.length)) return []
  const lineStarts = [0]
  for (let offset = markdown.indexOf("\n"); offset !== -1; offset = markdown.indexOf("\n", offset + 1))
    lineStarts.push(offset + 1)
  const ranges: [number, number][] = []
  const ancestors: number[] = []
  for (const [index, position] of positions.entries()) {
    const start = lineStarts[position.line]!
    while (ancestors.length && positions[ancestors.at(-1)!]!.depth >= position.depth)
      ranges[ancestors.pop()!]![1] = start
    ranges.push([start, markdown.length])
    ancestors.push(index)
  }
  return section.headingIndexes?.indexes.map(index => ranges[index]!) ?? ranges
}
