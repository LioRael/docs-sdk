import { unified } from "unified"
import remarkParse from "remark-parse"
import remarkGfm from "remark-gfm"

export const markdownParser = unified().use(remarkParse).use(remarkGfm)

/** Locate headings in the published Markdown using the compiler's block grammar. */
export function headingLines(markdown: string) {
  const lines: number[] = []
  function visit(node: ReturnType<typeof markdownParser.parse>["children"][number]) {
    if (node.type === "heading" && node.position) lines.push(node.position.start.line - 1)
    else if ("children" in node) node.children.forEach(visit)
  }
  markdownParser.parse(markdown).children.forEach(visit)
  return lines
}
