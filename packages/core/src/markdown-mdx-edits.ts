import { type MdxSourceOptions } from "./markdown-mdx.js"
import { inspectMdx } from "./markdown-inspection.js"
import { maskMdxFrontmatter, parseMdx } from "./markdown-mdx.js"
import { DocsError } from "./model.js"
import { type Node, parser } from "./markdown-renderer.js"
import { markdownLinks } from "./markdown-links.js"
import type { LiteralBlock } from "./content.js"
import { type ValueReference, interpolateValues, hasValueToken } from "./values.js"

export interface MdxAttributeEdit {
  type: "mdx.attribute"
  /** UTF-16 offset of the element's opening angle bracket in the original MDX. */
  offset: number
  component: string
  name: string
  expected: string | null
  value: string | null
}

/** Locate elements and literal properties in supported semantic MDX, keeping offsets into the original source. */
export function editableMdxElements(
  source: string,
  options: MdxSourceOptions & { allowCustomElements?: boolean } = {},
) {
  const body = options.page
    ? maskMdxFrontmatter(source, options.file ?? "content.mdx")
    : source.replace(/^---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?=\r?\n|$)/, (header) =>
        header.replace(/[^\r\n]/g, " "),
      )
  const unsupported = options.allowCustomElements
    ? undefined
    : inspectMdx(body).find((node) => !node.supported)
  if (unsupported)
    throw new DocsError("DOCS_EDIT_INVALID", "Cannot edit unsupported semantic MDX.", {
      ...(options.file && { source: options.file }),
      line: unsupported.line,
    })
  type Element = {
    offset: number
    end: number
    component: string
    attributes: { name: string; value: string; start: number; end: number }[]
  }
  const elements: Element[] = []
  function visit(node: ReturnType<typeof parseMdx> | Node) {
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      const attributes = node.attributes.flatMap((attribute) =>
        attribute.type === "mdxJsxAttribute" &&
        typeof attribute.value === "string" &&
        attribute.position
          ? [
              {
                name: attribute.name,
                value: attribute.value,
                start: attribute.position.start.offset!,
                end: attribute.position.end.offset!,
              },
            ]
          : [],
      )
      elements.push({
        offset: node.position!.start.offset!,
        end: node.position!.end.offset!,
        component: node.name ?? "",
        attributes,
      })
    }
    if ("children" in node) for (const child of node.children) visit(child)
  }
  visit(parseMdx(body))
  return elements
}

/** Source spans whose text can contain a value binding, using the same nodes as projection. */
export function markdownValueSpans(source: string, options: MdxSourceOptions = {}) {
  const body = options.page ? maskMdxFrontmatter(source, options.file ?? "content.md") : source
  const tree = options.file?.endsWith(".mdx") ? parseMdx(body) : parser.parse(body)
  const spans: { start: number; end: number }[] = []
  function visit(node: Node) {
    if (
      node.type === "text" ||
      (node.type === "code" && /(?:^|\s)docs-values(?:\s|$)/.test(node.meta ?? ""))
    ) {
      const start = node.position?.start.offset
      const end = node.position?.end.offset
      if (start !== undefined && end !== undefined) spans.push({ start, end })
    }
    if ("children" in node) for (const child of node.children) visit(child)
  }
  for (const node of tree.children) visit(node)
  for (const { range } of markdownLinks(body, {
    mdx: options.file?.endsWith(".mdx"),
    sourceRanges: true,
  }))
    if (range) spans.push(range)
  return spans
}

/** Replace one literal MDX property, preserving all other source bytes. */
export function editMdxAttribute(
  source: string,
  edit: MdxAttributeEdit,
  options: MdxSourceOptions = {},
) {
  const invalid = (reason: string): never => {
    throw new DocsError("DOCS_EDIT_INVALID", reason, { field: edit.name })
  }
  if (!/^[a-zA-Z][a-zA-Z0-9-]*$/.test(edit.name)) return invalid("Invalid property name.")
  const locate = (text: string) =>
    editableMdxElements(text, options).find(
      (element) => element.offset === edit.offset && element.component === edit.component,
    )
  const element = locate(source)
  if (!element) return invalid("The addressed component has moved or changed.")
  const matches = element.attributes.filter((attribute) => attribute.name === edit.name)
  if (matches.length > 1) return invalid("The element repeats this property.")
  const current = matches[0]
  if ((current?.value ?? null) !== edit.expected)
    return invalid("The property differs from the expected value.")
  if (edit.value === edit.expected) return source
  const insert = edit.offset + 1 + edit.component.length
  let start = current?.start ?? insert,
    end = current?.end ?? insert,
    replacement = ""
  if (edit.value !== null) {
    const quote = current ? source[current.end - 1]! : '"'
    if (quote !== "'" && quote !== '"') return invalid("Expected a quoted literal.")
    const encoded = edit.value
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(quote, quote === "'" ? "&apos;" : "&quot;")
    if (current) {
      start += source.slice(current.start, current.end).indexOf(quote) + 1
      end--
      replacement = encoded
    } else replacement = " " + edit.name + "=" + quote + encoded + quote
  }
  const next = source.slice(0, start) + replacement + source.slice(end)
  const result = locate(next)?.attributes.find((attribute) => attribute.name === edit.name)
  if ((result?.value ?? null) !== edit.value)
    return invalid("The replacement cannot be represented as a literal MDX property.")
  return next
}

/** Project a native content node's textual fields with the same scalar grammar as authored Markdown. */
export function projectBlockValues(
  blocks: readonly LiteralBlock[],
  read: (ref: ValueReference, line?: number) => import("./content-schema.js").JsonValue,
): LiteralBlock[] {
  function replace(text: string) {
    return interpolateValues(text, (ref) => read(ref))
  }
  function walk(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(walk)
    if (!value || typeof value !== "object") return value
    const node = { ...value } as Record<string, unknown>
    if (node.type === "markdown" && typeof node.value === "string" && hasValueToken(node.value)) {
      const tree = parser.parse(node.value)
      tree.children = tree.children.map((child) => walk(child) as typeof child)
      node.value = parser.stringify(tree).trimEnd()
    } else if (
      (node.type === "text" ||
        ((node.type === "codeBlock" || (node.type === "code" && "lang" in node)) &&
          /(?:^|\s)docs-values(?:\s|$)/.test(String(node.meta ?? "")))) &&
      typeof node.value === "string"
    )
      node.value = replace(node.value)
    for (const key of ["url", "alt", "title"])
      if (typeof node[key] === "string") node[key] = replace(node[key])
    for (const key of ["children", "blocks", "items", "rows"])
      if (Array.isArray(node[key])) node[key] = walk(node[key])
    return node
  }
  return blocks.map((block) => walk(block) as LiteralBlock)
}
