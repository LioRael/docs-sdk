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
