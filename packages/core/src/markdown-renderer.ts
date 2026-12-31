import { type ProjectionLoss, DocsError } from "./model.js"
import { type IslandActivation } from "./components.js"
import { type IslandPreload, exampleModuleKey, webExampleVariants } from "./source-reference.js"
import { markdownParser } from "./markdown-parser.js"
import remarkStringify, { type Options as StringifyOptions } from "remark-stringify"
import remarkMdx from "remark-mdx"
import remarkGfm from "remark-gfm"
import { unified } from "unified"
import remarkRehype, { defaultHandlers } from "remark-rehype"
import { codeTitle } from "./markdown-parser.js"
import { codeLinePresentation } from "./code-lines.js"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import rehypeStringify from "rehype-stringify"
import type { ProjectedOutline, OutlineContribution } from "@docs-sdk-dev/reader"

/**
 * A project component's projection in the tree: transparent in Markdown, a `data-docs-component` wrapper on the web.
 * `fallback` keeps the compiled children for an island to mount with.
 */
export type PropBindings = Record<
  string,
  {
    key: string
    writable: boolean
    scope?: import("./content-schema.js").DocumentValueReference["kind"]
    select?: string
  }
>
export type LiveText = readonly (string | import("./content-schema.js").DocumentValueReference)[]
export interface DocumentNode {
  type: "docsScope" | "docsText" | "docsWhen"
  children: Node[]
  state?: import("./content-schema.js").Arguments
  derivedState?: import("./content-schema.js").DocumentStateDerivations
  inputs?: import("./content-schema.js").DocumentInputs
  instance?: string
  liveText?: LiveText
  when?: import("./content-schema.js").DocumentValueReference
  hidden?: boolean
}
export const documentNode = (node: DocumentNode) => node as unknown as Node
export interface ComponentNode {
  fallbackLosses?: ProjectionLoss[]
  fallbackSource?: string
  bindings?: PropBindings
  example?: NonNullable<import("./model.js").Fragment["example"]>
  exampleOutline?: true
  exampleAnchor?: string
  type: "docsComponent"
  contentType?: string
  name: string
  props: string
  inline: boolean
  island: boolean
  activation?: IslandActivation
  preload?: IslandPreload
  children: Node[]
  content: Node[]
  position?: Node["position"]
}
/**
 * The printer and rehype accept custom nodes at runtime, while mdast only declares the standard grammar.
 * Keep the insertion cast here, where the handlers for the extension are registered.
 */
export function componentTreeNode(node: ComponentNode): Node {
  return node as unknown as Node
}

export function componentPhrasingNode(
  node: ComponentNode,
): Extract<Node, { type: "paragraph" }>["children"][number] {
  return node as unknown as Extract<Node, { type: "paragraph" }>["children"][number]
}

type MarkdownHandlers = NonNullable<StringifyOptions["handlers"]>
type MarkdownHandle = NonNullable<MarkdownHandlers[keyof MarkdownHandlers]>
const componentPrinter: MarkdownHandlers &
  Record<DocumentNode["type"] | "docsComponent", MarkdownHandle> = {
  docsScope(node: DocumentNode, _, state, info) {
    return state.containerFlow(
      documentNode(node) as Parameters<typeof state.containerFlow>[0],
      info,
    )
  },
  docsWhen(node: DocumentNode, _, state, info) {
    return node.hidden
      ? ""
      : state.containerFlow(documentNode(node) as Parameters<typeof state.containerFlow>[0], info)
  },
  docsText(node: DocumentNode, _, state, info) {
    return state.containerPhrasing(
      documentNode(node) as Parameters<typeof state.containerPhrasing>[0],
      info,
    )
  },
  docsComponent(node: ComponentNode, _, state, info) {
    // Keep the extension parent so remark's joins see the same surrounding node.
    const parent = componentTreeNode(node)
    return node.inline
      ? state.containerPhrasing(parent as Parameters<typeof state.containerPhrasing>[0], info)
      : state.containerFlow(parent as Parameters<typeof state.containerFlow>[0], info)
  },
}
export const parser = markdownParser().use(remarkStringify, { handlers: componentPrinter })
export const blockPrinter = markdownParser().use(remarkStringify, {
  fences: true,
  bullet: "-",
  handlers: componentPrinter,
})
/** Serialize the portable Markdown projection as literal MDX without turning prose into expressions. */
export function markdownAsMdx(markdown: string, source: string) {
  const tree = parser.parse(markdown)
  function check(node: Node) {
    if (node.type === "html")
      throw new DocsError("DOCS_SCAFFOLD_MDX", "Raw HTML needs an authored MDX projection.", {
        source,
        line: node.position?.start.line,
      })
    if ("children" in node && Array.isArray(node.children))
      for (const child of node.children) check(child)
  }
  for (const child of tree.children) check(child)
  return markdownParser()
    .use(remarkMdx)
    .use(remarkStringify, { fences: true, bullet: "-" })
    .stringify(tree)
}
// Generated tables use the established compact reference-page format, with three dashes per delimiter.
export const templateTablePrinter = blockPrinter().use(remarkGfm, { stringLength: () => 3 })
export const isBreakTag = (value: string | undefined) =>
  value !== undefined && /^<br\s*\/?>$/i.test(value.trim())

const componentHtml = {
  docsScope(state: Parameters<typeof defaultHandlers.html>[0], node: DocumentNode) {
    return {
      type: "element" as const,
      tagName: "div",
      properties: {
        dataDocsScope: "",
        ...(node.instance && { dataDocsInstance: node.instance }),
        ...(node.state && { dataDocsState: JSON.stringify(node.state) }),
        ...(node.derivedState && { dataDocsDerivedState: JSON.stringify(node.derivedState) }),
        ...(node.inputs && { dataDocsInputs: JSON.stringify(node.inputs) }),
      },
      children: state.all({ type: "root", children: node.children }),
    }
  },
  docsWhen(state: Parameters<typeof defaultHandlers.html>[0], node: DocumentNode) {
    if (node.hidden && !node.when) return
    return {
      type: "element" as const,
      tagName: "div",
      properties: {
        ...(node.when && { dataDocsWhen: JSON.stringify(node.when) }),
        ...(node.hidden && { hidden: true }),
      },
      children: state.all({ type: "root", children: node.children }),
    }
  },
  docsText(state: Parameters<typeof defaultHandlers.html>[0], node: DocumentNode) {
    return {
      type: "element" as const,
      tagName: "span",
      properties: { dataDocsLiveText: JSON.stringify(node.liveText) },
      children: state.all({ type: "root", children: node.children }),
    }
  },

  docsComponent(state: Parameters<typeof defaultHandlers.html>[0], component: ComponentNode) {
    const tagName = component.inline ? "span" : "div"
    const children = state.all(componentTreeNode(component))
    if (component.example) {
      const example = component.example
      const carrier =
        component.exampleOutline &&
        children
          .filter((child) => child.type === "element")
          .find((child) => typeof child.properties.dataDocsOutlineIndex === "number")
      const index = carrier?.properties?.dataDocsOutlineIndex
      if (carrier) delete carrier.properties!.dataDocsOutlineIndex
      return {
        type: "element" as const,
        tagName,
        properties: {
          dataDocsExampleFrame: "",
          dataDocsExampleAnchor: component.exampleAnchor,
          ...(index === undefined ? {} : { dataDocsOutlineIndex: index }),
        },
        children: [
          { type: "element", tagName, properties: { dataDocsExampleFallback: "" }, children },
          {
            type: "element" as const,
            tagName,
            properties: {
              dataDocsPreload: example.preload,
              dataDocsExampleIsland: example.framework && exampleModuleKey(example),
              dataDocsExampleFramework: example.framework,
              dataDocsExampleGroupFallback: example.groupFallbackHtml,
              dataDocsExampleScope: example.contextScope && JSON.stringify(example.contextScope),
              dataDocsExampleVariants:
                example.variants && JSON.stringify(webExampleVariants(example.variants)),
              dataDocsExample: example.source,
              dataDocsExampleName: example.id,
              dataDocsExampleExport: example.export,
              dataDocsExampleServerPreview: example.serverPreview === false ? "off" : undefined,
              dataDocsExamplePreview: example.preview && JSON.stringify(example.preview),
              dataDocsExampleSetup: example.setup?.packages.length
                ? JSON.stringify(example.setup)
                : undefined,
              dataDocsExampleFiles:
                !example.variants && example.files && JSON.stringify(example.files),
              dataDocsExampleContext: JSON.stringify(example.projectionContext ?? example.context),
              dataDocsControls: example.controls && JSON.stringify(example.controls),
            },
            children: [],
          },
        ],
      }
    }
    // An island receives the compiled children; the projection is what readers see until it mounts.
    const content =
      component.island && component.content.length
        ? [
            {
              type: "element" as const,
              tagName,
              properties: { dataDocsChildren: "", hidden: true },
              children: state.all({ type: "root", children: component.content }),
            },
          ]
        : []
    return {
      type: "element" as const,
      tagName,
      properties: {
        dataDocsComponent: component.name,
        ...(component.contentType && { dataDocsType: component.contentType }),
        dataDocsProps: component.props,
        ...(component.bindings && { dataDocsBindings: JSON.stringify(component.bindings) }),
        ...(component.island && {
          dataDocsIsland: "",
          ...(component.preload && { dataDocsPreload: component.preload }),
          ...(component.activation && { dataDocsActivation: component.activation }),
        }),
      },
      children: [...children, ...content],
    }
  },
}

// A titled code block becomes a figure captioned with its title. The sanitizer allows figure and figcaption, which
// carry no attributes, on top of its default schema.
export const html = unified()
  .use(remarkRehype, {
    handlers: {
      listItem(state, node, parent) {
        const item = defaultHandlers.listItem(state, node, parent)
        if (node.data && "docsFolderOpen" in node.data) {
          item.children = [
            {
              type: "element",
              tagName: "details",
              properties: { open: node.data.docsFolderOpen === true },
              children: item.children,
            },
          ]
        }
        return item
      },
      html(state, node, parent) {
        if (!isBreakTag(node.value)) return defaultHandlers.html(state, node)
        const lineBreak = { type: "element" as const, tagName: "br", properties: {}, children: [] }
        return parent?.type === "root" ||
          parent?.type === "blockquote" ||
          parent?.type === "listItem"
          ? { type: "element", tagName: "p", properties: {}, children: [lineBreak] }
          : lineBreak
      },
      code(state, node: Extract<Node, { type: "code" }>) {
        const block = defaultHandlers.code(state, node)
        // A theme's code annotator, such as Twoslash, reads this flag at render time; the HTML stays plain code.
        if (/(?:^|\s)twoslash(?:\s|$)/.test(node.meta ?? "")) block.properties.dataDocsTwoslash = ""
        // The group already names each file in its tab (or its static list label).
        const panel =
          node.data && "docsCodePanel" in node.data ? node.data.docsCodePanel : undefined
        const title = panel === "CodeGroup" ? undefined : codeTitle(node.meta)
        const root = title
          ? {
              type: "element" as const,
              tagName: "figure",
              properties: {},
              children: [
                {
                  type: "element" as const,
                  tagName: "figcaption",
                  properties: {},
                  children: [{ type: "text" as const, value: title }],
                },
                block,
              ],
            }
          : block
        const code = block.children[0]
        if (code?.type === "element") {
          // remark adds a fence newline. A generated install command is a single literal line.
          if (panel === "PackageInstall") code.children = [{ type: "text", value: node.value }]
          if (typeof code.properties.dataDocsOutlineIndex === "number") {
            Object.assign(root.properties, {
              dataDocsOutlineIndex: code.properties.dataDocsOutlineIndex,
            })
            delete code.properties.dataDocsOutlineIndex
          }
          if (node.meta && !Object.hasOwn(block.properties, "dataDocsTwoslash")) {
            const lines = node.value.split("\n")
            const presentation = codeLinePresentation(node.meta, lines.length)
            if (presentation) {
              block.properties.dataDocsDecoratedCode = ""
              if (presentation.hasFocus) block.properties.dataDocsCodeFocus = ""
              code.children = lines.flatMap((value, index): typeof code.children => [
                ...(presentation.numbered
                  ? [
                      {
                        type: "element" as const,
                        tagName: "span",
                        properties: { ariaHidden: "true", dataDocsLine: index + 1 },
                        children: [],
                      },
                    ]
                  : []),
                {
                  type: "element",
                  tagName: "span",
                  properties: { dataDocsCodeLine: presentation.lines[index]!.join(" ") },
                  children: [{ type: "text", value }],
                },
                { type: "text", value: "\n" },
              ])
            }
          }
        }
        return root
      },
      ...componentHtml,
    },
  })
  .use(rehypeSanitize, {
    ...defaultSchema,
    tagNames: [
      ...(defaultSchema.tagNames ?? []),
      "figure",
      "figcaption",
      "details",
      "summary",
      "time",
      "audio",
      "video",
    ],
    attributes: {
      ...defaultSchema.attributes,
      "*": [
        ...(defaultSchema.attributes?.["*"] ?? []),
        "dataDocsHeadingIndex",
        "dataDocsOutlineIndex",
        "dataDocsLiveText",
      ],
      audio: ["controls", "preload", "src", "ariaLabel"],
      video: ["controls", "preload", "src", "ariaLabel"],
      time: ["dateTime"],
      blockquote: [
        ...(defaultSchema.attributes?.blockquote ?? []),
        ["role", "note"],
        "dataDocsCallout",
        ["dataDocsCalloutType", "note", "tip", "important", "warning", "danger"],
      ],
      p: [...(defaultSchema.attributes?.p ?? []), "dataDocsCalloutTitle"],
      ol: [...(defaultSchema.attributes?.ol ?? []), "dataDocsSteps"],
      pre: [
        ...(defaultSchema.attributes?.pre ?? []),
        "dataDocsTwoslash",
        "dataDocsDecoratedCode",
        "dataDocsCodeFocus",
      ],
      div: [
        ...(defaultSchema.attributes?.div ?? []),
        ["dataDocsAccordions", "single", "multiple"],
        "dataDocsExample",
        "dataDocsExampleName",
        "dataDocsExampleExport",
        "dataDocsExampleServerPreview",
        "dataDocsExampleFiles",
        "dataDocsExamplePreview",
        "dataDocsExampleSetup",
        "dataDocsExampleIsland",
        "dataDocsExampleFramework",
        "dataDocsExampleContext",
        "dataDocsExampleVariants",
        "dataDocsExampleGroupFallback",
        "dataDocsExampleScope",
        "dataDocsExampleFallback",
        "dataDocsExampleFrame",
        "dataDocsExampleAnchor",
        "dataDocsControls",
        "dataDocsWhen",
        "dataDocsState",
        "dataDocsDerivedState",
        "dataDocsScope",
        "dataDocsInstance",
        "dataDocsInputs",
        "dataDocsComponent",
        "dataDocsType",
        "dataDocsProps",
        "dataDocsBindings",
        "dataDocsChildren",
        "dataDocsIsland",
        "dataDocsActivation",
        "dataDocsPreload",
        "hidden",
      ],
      span: [
        ...(defaultSchema.attributes?.span ?? []),
        "dataDocsExampleFallback",
        "dataDocsCardDescription",
        "dataDocsCodeLine",
        "dataDocsLine",
        "ariaHidden",
        "dataDocsComponent",
        "dataDocsType",
        "dataDocsProps",
        "dataDocsBindings",
        "dataDocsChildren",
        "dataDocsIsland",
        "dataDocsActivation",
        "dataDocsPreload",
        "hidden",
      ],
      ul: [
        ...(defaultSchema.attributes?.ul ?? []),
        ["dataDocsTabs", "panels"],
        "dataDocsCodeTabs",
        "dataDocsPackageInstall",
        "dataDocsPreference",
        "dataDocsCards",
        "dataDocsFileList",
        ["role", "list"],
      ],
      table: [...(defaultSchema.attributes?.table ?? []), "dataDocsTypeTable", ["role", "table"]],
      tr: [...(defaultSchema.attributes?.tr ?? []), ["role", "row"]],
      th: [...(defaultSchema.attributes?.th ?? []), ["role", "columnheader"]],
      td: [
        ...(defaultSchema.attributes?.td ?? []),
        ["role", "cell"],
        ["dataDocsTypeField", "name", "type", "required", "optional", "default", "description"],
      ],
      li: [...(defaultSchema.attributes?.li ?? []), "dataDocsTabValue", "dataDocsEmptyFolder"],
      details: [
        ...(defaultSchema.attributes?.details ?? []),
        "dataDocsAnchor",
        ["name", /^docs-disclosure-[0-9]+$/],
      ],
    },
  })
  .use(rehypeStringify)
export type Node = ReturnType<typeof parser.parse>["children"][number]
export type HastNode = {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: HastNode[]
  position?: Node["position"]
}
const sanitizedIdPrefix = defaultSchema.clobberPrefix ?? ""
const footnoteLabelId = sanitizedIdPrefix + "footnote-label"

/** GitHub-style heading slug, as Fumadocs and most Markdown hosts produce: `## Install the CLI` → `install-the-cli`. */
export function headingSlug(text: string) {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-")
}
/**
 * Give each heading an `id` from its text, after sanitizing (which would otherwise prefix it), numbering repeats
 * (`usage`, `usage-1`). `custom` holds the ids authors chose (`## Install [#setup]`), in heading order. Returns the
 * headings in order so links can be checked and search can point at them.
 */
export function anchorElements(
  root: HastNode,
  custom: (string | undefined)[],
  footnoteScope: string,
  semantic: readonly ProjectedOutline[],
  source: string,
  hiddenHeadings: ReadonlySet<number> = new Set(),
) {
  const anchors: string[] = []
  const headings: { id: string; text: string; depth: number }[] = []
  const conditionalHeadings: { id: string; text: string; depth: number; index: number }[] = []
  const indexes: number[] = []
  const exampleAnchors: { node: HastNode; id: string }[] = []
  const placements: { element: HastNode; index: number; headingCount: number }[] = []
  const occupied = new Set<string>()
  const scopedFootnoteLabelId = footnoteLabelId + (footnoteScope ? "--" + footnoteScope : "")
  const text = (node: HastNode): string =>
    node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(text).join("")
  const headingIds = new Set<string>()
  const visit = (node: HastNode, hidden = false, conditional = false) => {
    const properties = node.properties
    conditional ||= typeof properties?.dataDocsWhen === "string"
    hidden ||= conditional && properties?.hidden === true
    if (
      properties &&
      (properties.dataFootnoteRef === true || Object.hasOwn(properties, "dataFootnoteBackref"))
    ) {
      // The sanitizer prefixes IDs and ARIA ID references, but leaves local hrefs intact.
      if (typeof properties.href === "string" && properties.href.startsWith("#"))
        properties.href = "#" + sanitizedIdPrefix + properties.href.slice(1)
      if (properties.dataFootnoteRef === true) properties.ariaDescribedBy = [scopedFootnoteLabelId]
    }
    if (properties?.id === footnoteLabelId) properties.id = scopedFootnoteLabelId
    if (typeof properties?.id === "string") occupied.add(properties.id)
    if (typeof properties?.dataDocsExampleAnchor === "string") {
      exampleAnchors.push({ node, id: properties.dataDocsExampleAnchor })
      delete properties.dataDocsExampleAnchor
    }
    if (typeof properties?.dataDocsOutlineIndex === "number") {
      placements.push({
        element: node,
        index: properties.dataDocsOutlineIndex,
        headingCount: headings.length,
      })
      delete properties.dataDocsOutlineIndex
    }
    if (
      node.tagName === "details" &&
      typeof node.properties?.dataDocsAnchor === "string" &&
      node.children
    ) {
      const id = node.properties.dataDocsAnchor
      delete node.properties.dataDocsAnchor
      const start = node.children.findIndex((child) => child.tagName === "summary") + 1
      const body = node.children.splice(start)
      node.children.push({ type: "element", tagName: "div", properties: { id }, children: body })
      anchors.push(id)
      occupied.add(id)
    }
    if (node.type === "element" && /^h[1-6]$/.test(node.tagName ?? "")) {
      const index = node.properties?.dataDocsHeadingIndex
      // Renderer-generated labels have their own IDs and no authored Markdown heading.
      if (typeof index !== "number") return
      delete node.properties!.dataDocsHeadingIndex
      const label = text(node).trim()
      const base = custom[index] ?? headingSlug(label)
      if (!base) return
      let id = base
      for (let count = 1; headingIds.has(id); count++) id = `${base}-${count}`
      occupied.add(id)
      headingIds.add(id)
      const depth = Number(node.tagName!.slice(1))
      if (hidden) conditionalHeadings.push({ id, text: label, depth, index: headings.length })
      else {
        headings.push({ id, text: label, depth })
        indexes.push(index)
      }
      node.properties = {
        ...node.properties,
        id,
        ...(conditional && { dataDocsConditionalHeading: "" }),
      }
      return
    }
    node.children?.forEach((child) => visit(child, hidden, conditional))
  }
  visit(root)
  for (const { node, id } of exampleAnchors) {
    if (occupied.has(id))
      throw new DocsError("DOCS_OUTLINE_INVALID", "Duplicate example anchor " + id, { source })
    node.properties = { ...node.properties, id }
    occupied.add(id)
    anchors.push(id)
  }
  if (
    placements.length !== semantic.length ||
    new Set(placements.map((item) => item.index)).size !== semantic.length
  )
    throw new DocsError(
      "DOCS_OUTLINE_INVALID",
      "A projected outline block has no visible anchor.",
      { source },
    )
  const semanticEntries = placements.map(({ element, index, headingCount }) => {
    const { anchor, level = 3, ...entry } = semantic[index]!
    const base = anchor ?? "outline-" + (headingSlug(entry.text!) || "item")
    if (anchor !== undefined && occupied.has(anchor))
      throw new DocsError("DOCS_OUTLINE_INVALID", "Duplicate outline anchor " + anchor, { source })
    let id = base
    for (let count = 1; occupied.has(id); count++) id = base + "-" + count
    occupied.add(id)
    element.properties = { ...element.properties, id }
    anchors.push(id)
    return {
      index,
      entry: { ...entry, anchor: id, position: { index: headingCount, level } },
    } satisfies { index: number; entry: OutlineContribution }
  })
  const emitted = custom.map((_, i) => i).filter((i) => !hiddenHeadings.has(i))
  const portableIndexes = hiddenHeadings.size ? indexes.map((i) => emitted.indexOf(i)) : indexes
  const needsIndexes =
    portableIndexes.length !== emitted.length ||
    portableIndexes.some((index, position) => index !== position)
  return {
    semanticEntries,
    ...(headings.length ? { headings } : {}),
    ...(conditionalHeadings.length ? { conditionalHeadings } : {}),
    ...(anchors.length ? { anchors } : {}),
    headingSourceIndexes: indexes,
    ...(needsIndexes && { headingIndexes: { count: emitted.length, indexes: portableIndexes } }),
  }
}

export type Block = Extract<Node, { type: "blockquote" }>["children"][number]
