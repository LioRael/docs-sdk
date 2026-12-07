import { type ComponentRegistry } from "./components.js"
import {
  type Jsx,
  bindingAttributes,
  conditionTest,
  supported,
  literalCode,
  codeGroup,
  packageInstall,
  tabPanels,
  supportedList,
  supportedFiles,
  typeTableRows,
  semanticMedia,
  attributes,
  tabLabel,
  treeEntries,
  itemsOf,
  stepsOf,
} from "./markdown-components.js"
import { mdxNamedValue, parseMdx } from "./markdown-mdx.js"

/**
 * List the MDX constructs in a document without compiling it, using the same rule as compilation (see `supported`). `lineOffset` accounts for lines a caller removed, such as
 * frontmatter, so lines point into the original file.
 */
export function inspectMdx(
  text: string,
  options: { lineOffset?: number; components?: ComponentRegistry; sourceRanges?: boolean } = {},
): MdxConstruct[] {
  const constructs: MdxConstruct[] = []
  const offset = options.lineOffset ?? 0
  function visit(node: Jsx, insideSteps = false, item?: (node: Jsx) => boolean) {
    const line = node.position ? node.position.start.line + offset : undefined
    const endLine = node.position ? node.position.end.line + offset : undefined
    const span =
      options.sourceRanges &&
      node.position?.start.offset !== undefined &&
      node.position.end.offset !== undefined
        ? { range: { start: node.position.start.offset, end: node.position.end.offset } }
        : undefined
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      const literal =
        options.sourceRanges &&
        node.attributes?.every(
          (attr) =>
            attr.type === "mdxJsxAttribute" &&
            typeof attr.name === "string" &&
            (attr.value === null || typeof attr.value === "string"),
        )
      constructs.push({
        kind: "jsx",
        name: node.name ?? "<>",
        line,
        ...span,
        ...(span && { endLine }),
        ...(literal && {
          literalAttributes: Object.fromEntries(
            node.attributes!.map((attr) => [
              attr.name!,
              typeof attr.value === "string" ? attr.value : (true as const),
            ]),
          ),
        }),
        supported:
          !!bindingAttributes(node) ||
          (node.name === "When" && conditionTest(node) !== undefined) ||
          supported(node) ||
          !!literalCode(node) ||
          !!codeGroup(node) ||
          !!packageInstall(node) ||
          !!tabPanels(node) ||
          !!supportedList(node) ||
          supportedFiles(node) ||
          !!typeTableRows(node) ||
          !!semanticMedia(node) ||
          (insideSteps &&
            node.name === "Step" &&
            Object.keys(attributes(node) ?? { x: 1 }).length === 0) ||
          (insideSteps && node.name === "Tab" && tabLabel(node) !== null) ||
          (item?.(node) ?? false) ||
          (node.name === "Playground" && !!options.components?.get("Example")?.exampleAssets) ||
          (!!node.name && !!options.components?.has(node.name)),
      })
      const slots = node.name && options.components?.get(node.name)?.slots
      if (slots) {
        const seen = new Set<string>()
        for (const child of (node.children as Jsx[]) ?? [])
          visit(child, false, (part) => {
            const name = part.name?.slice(node.name!.length + 1)
            if (
              part.type !== "mdxJsxFlowElement" ||
              !part.name?.startsWith(node.name + ".") ||
              !name ||
              !slots.includes(name) ||
              seen.has(name) ||
              part.attributes?.length
            )
              return false
            seen.add(name)
            return true
          })
        return
      }
      if (supportedFiles(node)) {
        // Every entry of a supported tree is supported; list them so migration reports name each element.
        const walk = (entries: Jsx[]) =>
          entries.forEach((entry) => {
            visit({ ...entry, children: [] }, false, () => true)
            if (entry.name === "Folder") walk(treeEntries(entry.children as Jsx[])!)
          })
        walk(treeEntries(node.children as Jsx[])!)
        return
      }
      const list = supportedList(node)
      if (list) {
        for (const child of (node.children as Jsx[]) ?? [])
          for (const entry of itemsOf(child, list.item) ?? []) visit(entry, false, list.ok)
        return
      }
      if (supported(node) && node.name === "Steps") {
        for (const child of (node.children as Jsx[]) ?? [])
          for (const step of stepsOf(child) ?? []) visit(step, true)
        return
      }
      const panels = tabPanels(node)
      if (panels) {
        for (const { tab } of panels) visit(tab, false, () => true)
        return
      }
    } else if (
      node.type === "mdxjsEsm" ||
      node.type === "mdxFlowExpression" ||
      node.type === "mdxTextExpression"
    ) {
      constructs.push({
        kind: node.type === "mdxjsEsm" ? "esm" : "expression",
        name: (node.value ?? "").trim().split("\n")[0]!.slice(0, 80),
        line,
        endLine,
        ...span,
        supported: node.type !== "mdxjsEsm" && !!mdxNamedValue(node.value ?? ""),
      })
    }
    if (Array.isArray(node.children)) node.children.forEach((child) => visit(child))
  }
  for (const node of parseMdx(text).children) visit(node)
  return constructs
}

export interface MdxConstruct {
  kind: "jsx" | "esm" | "expression"
  /** Element name for JSX; the first line of code for imports, exports and expressions. */
  name: string
  line?: number
  /** The last line it spans, such as the last of several adjacent import lines that parse as one block. */
  endLine?: number
  /** Original UTF-16 source span, when requested by a source editor. */
  range?: { start: number; end: number }
  /** Literal JSX attributes when every attribute is static and sourceRanges was requested. */
  literalAttributes?: Record<string, string | true>
  /** Whether compilation can project it to every target today. */
  supported: boolean
}
