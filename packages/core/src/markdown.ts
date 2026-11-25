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

export interface MdxConstruct {
  kind: "jsx" | "esm" | "expression"
  /** Element name for JSX; the first line of code for imports, exports and expressions. */
  name: string
  line?: number
  /** Whether compilation can project it to every target today. */
  supported: boolean
}

/**
 * List the MDX constructs in a document without compiling it, using the same rule as compilation: only an
 * attribute-free `<Callout>` block projects today. `lineOffset` accounts for lines a caller removed, such as
 * frontmatter, so lines point into the original file.
 */
export function inspectMdx(text: string, options: { lineOffset?: number } = {}): MdxConstruct[] {
  const constructs: MdxConstruct[] = []
  const offset = options.lineOffset ?? 0
  function visit(node: { type: string; name?: string | null; value?: string; attributes?: unknown[]; children?: unknown;
    position?: { start: { line: number } } }) {
    const line = node.position ? node.position.start.line + offset : undefined
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      constructs.push({ kind: "jsx", name: node.name ?? "<>", line,
        supported: node.type === "mdxJsxFlowElement" && node.name === "Callout" && (node.attributes?.length ?? 0) === 0 })
    } else if (node.type === "mdxjsEsm" || node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
      constructs.push({ kind: node.type === "mdxjsEsm" ? "esm" : "expression", name: (node.value ?? "").trim().split("\n")[0]!.slice(0, 80),
        line, supported: false })
    }
    if (Array.isArray(node.children)) node.children.forEach(visit)
  }
  visit(mdx.parse(text) as never)
  return constructs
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
