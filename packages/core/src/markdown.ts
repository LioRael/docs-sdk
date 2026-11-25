import { unified } from "unified"
import remarkParse from "remark-parse"
import remarkGfm from "remark-gfm"
import remarkMdx from "remark-mdx"
import remarkStringify from "remark-stringify"
import remarkRehype from "remark-rehype"
import rehypeSanitize from "rehype-sanitize"
import rehypeStringify from "rehype-stringify"
import { DocsError } from "./model.js"

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkStringify)
const mdx = unified().use(remarkParse).use(remarkGfm).use(remarkMdx)
const html = unified().use(remarkRehype).use(rehypeSanitize).use(rehypeStringify)
type Node = ReturnType<typeof parser.parse>["children"][number]

type Block = Extract<Node, { type: "blockquote" }>["children"][number]

function isBlock(node: Node): node is Block {
  return ["blockquote", "code", "definition", "footnoteDefinition", "heading", "html", "list",
    "paragraph", "table", "thematicBreak"].includes(node.type)
}

function projectMdx(node: Node, source: string, section?: string): Node {
  if (node.type === "mdxJsxFlowElement" && node.name === "Callout" && node.attributes.length === 0) {
    const children = node.children.map(child => projectMdx(child, source, section))
    if (children.every(isBlock)) return { type: "blockquote", children, position: node.position }
  }
  function assertProjected(child: { type: string; children?: unknown; position?: Node["position"] }) {
    if (child.type.startsWith("mdx")) {
      throw new DocsError("DOCS_PROJECTION_MISSING", "This MDX construct needs a registered text projection.",
        { source, section, line: child.position?.start.line })
    }
    if (Array.isArray(child.children)) child.children.forEach(assertProjected)
  }
  assertProjected(node)
  return node
}

export type ResolveLink = (source: string, url: string) => string
export function compileMarkdown(text: string, source: string, section?: string, headingLevel = 1, resolveLink?: ResolveLink) {
  const isMdx = source.endsWith(".mdx")
  const tree = (isMdx ? mdx : parser).parse(text)
  let changed = isMdx
  if (isMdx) {
    tree.children = tree.children.map(node => projectMdx(node, source, section))
  }
  // Raw HTML stays in Markdown but the sanitizer removes it from web output; record that instead of losing it silently.
  const losses: { target: "web"; kind: "raw-html"; severity: "warning"; line?: number; message: string }[] = []
  function visit(node: { type: string; url?: string; value?: string; children?: unknown; position?: { start: { line: number } } }) {
    if (node.type === "html" && node.value?.trim()) losses.push({ target: "web", kind: "raw-html", severity: "warning",
      line: node.position?.start.line,
      message: `Raw HTML ${JSON.stringify(node.value.trim().slice(0, 40))} is removed from web output. Use Markdown or a registered component.` })
    if (resolveLink && node.url !== undefined) {
      const next = resolveLink(source, node.url)
      if (next !== node.url) {
        node.url = next
        changed = true
      }
    }
    if (Array.isArray(node.children)) node.children.forEach(visit)
  }
  for (const node of tree.children) {
    if (section && node.type === "heading" && node.depth <= headingLevel) {
      throw new DocsError("DOCS_FRAGMENT_HEADING", "Fragment heading conflicts with the document structure.",
        { source, section, line: node.position?.start.line })
    }
    visit(node)
  }
  return {
    markdown: (changed ? parser.stringify(tree) : text).trim(),
    html: String(html.stringify(html.runSync(tree))),
    losses,
  }
}
