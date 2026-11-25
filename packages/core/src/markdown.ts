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

type Jsx = { type: string; name?: string | null; attributes?: { type: string; name?: string; value?: unknown }[]; children?: unknown[]; value?: string }
const calloutLabels: Record<string, string> = { info: "Note", note: "Note", warn: "Warning", warning: "Warning",
  error: "Danger", danger: "Danger", success: "Tip", tip: "Tip", idea: "Tip" }

/** String attributes of an element, or null when any attribute is an expression or spread. */
function attributes(node: Jsx) {
  const values: Record<string, string> = {}
  for (const attribute of node.attributes ?? []) {
    if (attribute.type !== "mdxJsxAttribute" || typeof attribute.value !== "string" || !attribute.name) return null
    values[attribute.name] = attribute.value
  }
  return values
}
const blank = (node: Jsx) => node.type === "text" && !node.value?.trim()
/**
 * The Steps a child of Steps holds: a block Step, or one-line Steps the parser joined into a paragraph when they sit
 * on adjacent lines. Null when the child holds anything else.
 */
function stepsOf(node: Jsx): Jsx[] | null {
  if (node.type === "mdxJsxFlowElement" && node.name === "Step") return [node]
  if (node.type !== "paragraph") return null
  const inline = (node.children as Jsx[] ?? []).filter(child => !blank(child))
  return inline.length && inline.every(child => child.type === "mdxJsxTextElement" && child.name === "Step") ? inline : null
}

/**
 * The semantic components every target can express. Callout takes an optional type (note, warning, danger, tip and
 * their Fumadocs spellings) and title; Steps holds only Step children. Compilation and inspectMdx share this rule.
 */
function supported(node: Jsx) {
  if (node.type !== "mdxJsxFlowElement") return false
  const values = attributes(node)
  if (!values) return false
  if (node.name === "Callout") return Object.keys(values).every(key => key === "title" || key === "type")
    && (values.type === undefined || Object.hasOwn(calloutLabels, values.type))
  if (node.name === "Steps") return Object.keys(values).length === 0
    && (node.children as Jsx[] ?? []).every(child => blank(child)
      || (stepsOf(child)?.every(step => Object.keys(attributes(step) ?? { x: 1 }).length === 0) ?? false))
  return false
}

function projectMdx(node: Node, source: string, section?: string): Node {
  const element = node as unknown as Jsx
  if (supported(element) && element.name === "Callout") {
    const values = attributes(element)!
    const children = (node as { children: Node[] }).children.map(child => projectMdx(child, source, section))
    const label = values.title ?? (values.type ? calloutLabels[values.type] : undefined)
    const heading = label ? [{ type: "paragraph", children: [{ type: "strong", children: [{ type: "text", value: label }] }] } as unknown as Node] : []
    if (children.every(isBlock)) return { type: "blockquote", children: [...heading, ...children] as Block[], position: node.position }
  }
  if (supported(element) && element.name === "Steps") {
    const items = (element.children as Jsx[]).filter(child => !blank(child)).flatMap(child => stepsOf(child)!).map(step => {
      const content = step.type === "mdxJsxTextElement"
        ? [{ type: "paragraph", children: step.children } as unknown as Node]
        : (step.children as Node[]).map(inner => projectMdx(inner, source, section))
      return { type: "listItem", spread: false, children: content }
    })
    const list = { type: "list", ordered: true, start: 1, spread: false, children: items, position: node.position } as unknown as Node
    assertProjectedTree(list, source, section)
    return list
  }
  assertProjectedTree(node, source, section)
  return node
}

function assertProjectedTree(node: Node, source: string, section?: string) {
  function assertProjected(child: { type: string; children?: unknown; position?: Node["position"] }) {
    if (child.type.startsWith("mdx")) {
      throw new DocsError("DOCS_PROJECTION_MISSING", "This MDX construct needs a registered text projection.",
        { source, section, line: child.position?.start.line })
    }
    if (Array.isArray(child.children)) child.children.forEach(assertProjected)
  }
  assertProjected(node)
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
 * List the MDX constructs in a document without compiling it, using the same rule as compilation (see `supported`). `lineOffset` accounts for lines a caller removed, such as
 * frontmatter, so lines point into the original file.
 */
export function inspectMdx(text: string, options: { lineOffset?: number } = {}): MdxConstruct[] {
  const constructs: MdxConstruct[] = []
  const offset = options.lineOffset ?? 0
  function visit(node: Jsx & { position?: { start: { line: number } } }, insideSteps = false) {
    const line = node.position ? node.position.start.line + offset : undefined
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      constructs.push({ kind: "jsx", name: node.name ?? "<>", line,
        supported: supported(node) || (insideSteps && node.name === "Step" && Object.keys(attributes(node) ?? { x: 1 }).length === 0) })
      if (supported(node) && node.name === "Steps") {
        for (const child of node.children as Jsx[] ?? []) for (const step of stepsOf(child) ?? []) visit(step as never, true)
        return
      }
    } else if (node.type === "mdxjsEsm" || node.type === "mdxFlowExpression" || node.type === "mdxTextExpression") {
      constructs.push({ kind: node.type === "mdxjsEsm" ? "esm" : "expression", name: (node.value ?? "").trim().split("\n")[0]!.slice(0, 80),
        line, supported: false })
    }
    if (Array.isArray(node.children)) node.children.forEach(child => visit(child as never))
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
