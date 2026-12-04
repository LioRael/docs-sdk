import {
  hasValueToken,
  interpolateValues,
  parseValueReference,
  type ValueReference,
} from "./values.js"
import {
  exampleModuleKey,
  type IslandPreload,
  webExampleVariants,
  contentScope,
  mergeContentScope,
  projectExample,
} from "./source-reference.js"
import { packageInstallCommands } from "./package-install.js"
import { planWebContent } from "./render-plan.js"
import { decodeString } from "micromark-util-decode-string"
import { parse, postprocess, preprocess } from "micromark"
import { isContentTree, isMediaBlock, mediaUrl, type MediaBlock } from "./content-schema.js"
import { blockLosses } from "@docs-sdk-dev/reader/composition"
import {
  annotationRenderer,
  type RenderedMark,
  checkInlineLink,
  projectAnnotation,
} from "./annotation-projection.js"
import type {
  AnnotationProjection,
  BlockOrigin,
  Inline,
  ListBlock,
  LiteralBlock,
} from "./content.js"
import { unified } from "unified"
import {
  markdownParser,
  projectedHeadings,
  treeHeadingPositions,
  visibleMarkdownText,
} from "./markdown-parser.js"
import remarkMdx from "remark-mdx"
import remarkGfm from "remark-gfm"
import remarkStringify from "remark-stringify"
import remarkRehype, { defaultHandlers } from "remark-rehype"
import rehypeSanitize, { defaultSchema } from "rehype-sanitize"
import rehypeStringify from "rehype-stringify"
import { DocsError, type Artifact, type ProjectionLoss } from "./model.js"
import type { OutlineContribution, ProjectedOutline } from "@docs-sdk-dev/reader"
import { pageBodyOffset } from "./pages.js"
import { componentProps, type IslandActivation, type ComponentRegistry } from "./components.js"
import { markdownAccessSegments } from "./access-content.js"

/**
 * A project component's projection in the tree: transparent in Markdown, a `data-docs-component` wrapper on the web.
 * `fallback` keeps the compiled children for an island to mount with.
 */
type PropBindings = Record<string, { key: string; writable: boolean }>
interface ComponentNode {
  fallbackLosses?: ProjectionLoss[]
  fallbackSource?: string
  bindings?: PropBindings
  example?: NonNullable<import("./model.js").Fragment["example"]>
  exampleOutline?: true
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
const componentPrinter = {
  docsComponent(node: ComponentNode, _: unknown, state: any, info: unknown) {
    return node.inline ? state.containerPhrasing(node, info) : state.containerFlow(node, info)
  },
}
const parser = markdownParser().use(remarkStringify, { handlers: componentPrinter as never })
const blockPrinter = markdownParser().use(remarkStringify, {
  fences: true,
  bullet: "-",
  handlers: componentPrinter as never,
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
const templateTablePrinter = blockPrinter().use(remarkGfm, { stringLength: () => 3 })
const createMdxParser = () => markdownParser().use(remarkMdx)
let mdx: ReturnType<typeof createMdxParser> | undefined
const parseMdx = (text: string) => (mdx ??= createMdxParser()).parse(text)
/** Compile finite authoring conditions through the regular Markdown and MDX pipeline. */
export function contextualMarkdown(
  text: string,
  source: string,
  dimensions: readonly { name: string; values: readonly string[]; default?: string }[],
  inherited: Record<string, string> = {},
) {
  if (!/\.mdx?$/.test(source) || !text.includes("<ContextContent")) return
  const tree = parseMdx(maskMdxFrontmatter(text, source))
  type Element = Jsx & {
    position?: { start: { offset?: number; line?: number }; end: { offset?: number } }
  }
  const axes = new Map(dimensions.map((axis) => [axis.name, axis]))
  const reads = new Set<string>()
  const groups: {
    from: number
    to: number
    cases: { selector: Record<string, string[]>; from: number; to: number }[]
  }[] = []
  function invalid(message: string, node: Element): never {
    throw new DocsError("DOCS_CONTEXT_CONTENT_INVALID", message, {
      source,
      line: node.position?.start.line,
    })
  }
  function range(node: Element) {
    return { from: node.position!.start.offset!, to: node.position!.end.offset! }
  }
  function visit(node: Element) {
    if (node.name === "When") invalid("When must be inside ContextContent.", node)
    if (node.name !== "ContextContent") {
      for (const child of node.children ?? []) visit(child as Element)
      return
    }
    if (node.type !== "mdxJsxFlowElement" || node.attributes?.length || !node.children?.length)
      invalid("ContextContent needs block-level When branches.", node)
    const cases = node.children!.map((branch) => {
      const item = branch as Element
      if (item.type !== "mdxJsxFlowElement" || item.name !== "When")
        invalid("Only When branches may appear directly inside ContextContent.", item)
      const selector: Record<string, string[]> = Object.create(null)
      for (const attribute of item.attributes ?? []) {
        const name = attribute.name
        const axis = typeof name === "string" ? axes.get(name) : undefined
        const values =
          typeof attribute.value === "string" ? attribute.value.trim().split(/\s+/) : []
        if (!axis || !values.length || values.some((value) => !axis.values.includes(value)))
          invalid("When needs declared Dimension values.", item)
        if (Object.hasOwn(selector, axis.name)) invalid("When repeats " + axis.name + ".", item)
        selector[axis.name] = values
        reads.add(axis.name)
      }
      const children = (item.children ?? []) as Element[]
      if (children.some((child) => JSON.stringify(child).includes('"name":"ContextContent"')))
        invalid("Place ContextContent groups beside one another.", item)
      const empty = range(item).to
      return {
        selector,
        from: children[0] ? range(children[0]).from : empty,
        to: children.length ? range(children.at(-1)!).to : empty,
      }
    })
    groups.push({ ...range(node), cases })
  }
  visit(tree as Element)
  if (!groups.length) return
  const defaults = Object.fromEntries(
    [...axes.values()].map(({ name, values, default: value }) => [
      name,
      inherited[name] ?? value ?? values[0],
    ]),
  )
  const keys = [...reads].sort().filter((name) => !Object.hasOwn(inherited, name))
  let selections: Record<string, string>[] = [{}]
  for (const key of keys) {
    const values = axes.get(key)!.values
    if (selections.length * values.length > 64)
      throw new DocsError(
        "DOCS_CONTEXT_CONTENT_INVALID",
        "A document can publish up to 64 context selections.",
        { source },
      )
    selections = selections.flatMap((selection) =>
      values.map((value) => ({ ...selection, [key]: value })),
    )
  }
  const pad = (from: number, to: number) => text.slice(from, to).replace(/[^\r\n]/g, "")
  function select(context: Record<string, string>) {
    const effective = { ...defaults, ...context }
    let from = 0
    let output = ""
    for (const group of groups) {
      const matches = group.cases.filter(({ selector }) =>
        Object.entries(selector).every(([name, values]) => values.includes(effective[name]!)),
      )
      const candidates = matches.filter(
        ({ selector }) =>
          !matches.some(
            ({ selector: other }) =>
              Object.entries(selector).every(([name, values]) =>
                other[name]?.every((value) => values.includes(value)),
              ) &&
              (Object.keys(other).length > Object.keys(selector).length ||
                Object.entries(selector).some(
                  ([name, values]) => other[name]!.length < values.length,
                )),
          ),
      )
      if (candidates.length > 1)
        throw new DocsError(
          "DOCS_CONTEXT_CONTENT_INVALID",
          "ContextContent has overlapping branches for " + JSON.stringify(context) + ".",
          { source },
        )
      const selected = candidates[0]
      output += text.slice(from, group.from)
      output += selected
        ? pad(group.from, selected.from) +
          text.slice(selected.from, selected.to) +
          pad(selected.to, group.to)
        : pad(group.from, group.to)
      from = group.to
    }
    return output + text.slice(from)
  }
  return {
    context: Object.fromEntries(keys.map((key) => [key, defaults[key]!])),
    text: select({}),
    variants: selections
      .filter((context) => keys.some((key) => defaults[key] !== context[key]))
      .map((context) => ({ context, text: select(context) })),
  }
}

/** Materialize Fumadocs show blocks for a host-declared static route. Unknown expressions remain for migration diagnostics. */
export function materializeFumadocsConditions(
  text: string,
  props: Readonly<Record<string, string>>,
) {
  type ConditionalNode = Jsx & {
    position?: { start: { offset?: number }; end: { offset?: number } }
  }
  const edits: { start: number; end: number }[] = []
  function condition(source: string) {
    const groups: boolean[] = []
    for (const group of source.split("||")) {
      const terms: boolean[] = []
      for (const term of group.split("&&")) {
        const match =
          /^\s*props\.([A-Za-z_$][\w$]*)\s*(===|!==)\s*(['"])([A-Za-z0-9_.-]+)\3\s*$/.exec(term)
        if (!match || !Object.hasOwn(props, match[1]!)) return undefined
        terms.push((props[match[1]!] === match[4]) === (match[2] === "==="))
      }
      groups.push(terms.every(Boolean))
    }
    return groups.some(Boolean)
  }
  function visit(node: ConditionalNode) {
    if (
      (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
      node.name === "show"
    ) {
      const [attribute] = node.attributes ?? []
      const value = attribute?.value as { type?: string; value?: string } | undefined
      const start = node.position?.start.offset,
        end = node.position?.end.offset
      if (
        node.attributes?.length === 1 &&
        attribute?.name === "when" &&
        value?.type === "mdxJsxAttributeValueExpression" &&
        typeof value.value === "string" &&
        start !== undefined &&
        end !== undefined
      ) {
        const keep = condition(value.value)
        if (keep === false) {
          edits.push({ start, end })
          return
        }
        const range = text.slice(start, end)
        const opening = /^<show\s+when\s*=\s*\{[^{}]*\}\s*>/.exec(range)
        const closing = /<\/show\s*>$/.exec(range)
        if (keep && opening && closing) {
          edits.push(
            { start, end: start + opening[0].length },
            { start: end - closing[0].length, end },
          )
        }
      }
    }
    for (const child of node.children ?? []) visit(child as ConditionalNode)
  }
  if (!text.includes("<show")) return text
  visit(parseMdx(text) as ConditionalNode)
  for (const edit of edits.sort((a, b) => b.start - a.start))
    text = text.slice(0, edit.start) + text.slice(edit.end)
  return text
}

/** The file name a code block's meta gives it, as in ```ts title="config.ts"; quotes are optional for one word. */
export function codeTitle(meta: string | null | undefined) {
  const match = /(?:^|\s)title=(?:"([^"]*)"|'([^']*)'|([^\s"']+))/.exec(meta ?? "")
  return match ? (match[1] ?? match[2] ?? match[3])!.trim() || undefined : undefined
}
const isBreakTag = (value: string | undefined) =>
  value !== undefined && /^<br\s*\/?>$/i.test(value.trim())

const componentHtml = {
  docsComponent(state: any, node: unknown) {
    const component = node as ComponentNode
    const tagName = component.inline ? "span" : "div"
    const children = state.all(component)
    if (component.example) {
      const example = component.example
      const carrier =
        component.exampleOutline &&
        children.find(
          (child: HastNode) => typeof child.properties?.dataDocsOutlineIndex === "number",
        )
      const index = carrier?.properties?.dataDocsOutlineIndex
      if (carrier) delete carrier.properties!.dataDocsOutlineIndex
      return {
        type: "element",
        tagName,
        properties: {
          dataDocsExampleFrame: "",
          ...(index === undefined ? {} : { dataDocsOutlineIndex: index }),
        },
        children: [
          { type: "element", tagName, properties: { dataDocsExampleFallback: "" }, children },
          {
            type: "element",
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
              dataDocsExampleSetup: example.setup && JSON.stringify(example.setup),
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
              type: "element",
              tagName,
              properties: { dataDocsChildren: "", hidden: true },
              children: state.all({ type: "root", children: component.content }),
            },
          ]
        : []
    return {
      type: "element",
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
} as {}

// A titled code block becomes a figure captioned with its title. The sanitizer allows figure and figcaption, which
// carry no attributes, on top of its default schema.
const html = unified()
  .use(remarkRehype, {
    handlers: {
      html(state, node, parent) {
        if (!isBreakTag(node.value)) return defaultHandlers.html(state, node)
        const lineBreak = { type: "element" as const, tagName: "br", properties: {}, children: [] }
        return parent?.type === "root" ||
          parent?.type === "blockquote" ||
          parent?.type === "listItem"
          ? { type: "element", tagName: "p", properties: {}, children: [lineBreak] }
          : lineBreak
      },
      code(state, node) {
        const block = defaultHandlers.code(state, node)
        // A theme's code annotator, such as Twoslash, reads this flag at render time; the HTML stays plain code.
        if (/(?:^|\s)twoslash(?:\s|$)/.test(node.meta ?? "")) block.properties.dataDocsTwoslash = ""
        const title = codeTitle(node.meta)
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
        if (code?.type === "element" && typeof code.properties.dataDocsOutlineIndex === "number") {
          Object.assign(root.properties, {
            dataDocsOutlineIndex: code.properties.dataDocsOutlineIndex,
          })
          delete code.properties.dataDocsOutlineIndex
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
      ],
      audio: ["controls", "preload", "src", "ariaLabel"],
      video: ["controls", "preload", "src", "ariaLabel"],
      time: ["dateTime"],
      blockquote: [
        ...(defaultSchema.attributes?.blockquote ?? []),
        ["role", "note"],
        "dataDocsCallout",
      ],
      ol: [...(defaultSchema.attributes?.ol ?? []), "dataDocsSteps"],
      pre: [...(defaultSchema.attributes?.pre ?? []), "dataDocsTwoslash"],
      div: [
        ...(defaultSchema.attributes?.div ?? []),
        ["dataDocsAccordions", "single", "multiple"],
        "dataDocsExample",
        "dataDocsExampleName",
        "dataDocsExampleExport",
        "dataDocsExampleServerPreview",
        "dataDocsExampleFiles",
        "dataDocsExampleIsland",
        "dataDocsExampleFramework",
        "dataDocsExampleContext",
        "dataDocsExampleVariants",
        "dataDocsExampleGroupFallback",
        "dataDocsExampleScope",
        "dataDocsExampleFallback",
        "dataDocsExampleFrame",
        "dataDocsControls",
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
      ],
      table: [...(defaultSchema.attributes?.table ?? []), "dataDocsTypeTable", ["role", "table"]],
      tr: [...(defaultSchema.attributes?.tr ?? []), ["role", "row"]],
      th: [...(defaultSchema.attributes?.th ?? []), ["role", "columnheader"]],
      td: [
        ...(defaultSchema.attributes?.td ?? []),
        ["role", "cell"],
        ["dataDocsTypeField", "name", "type", "required", "optional", "default", "description"],
      ],
      li: [...(defaultSchema.attributes?.li ?? []), "dataDocsTabValue"],
      details: [
        ...(defaultSchema.attributes?.details ?? []),
        "dataDocsAnchor",
        ["name", /^docs-disclosure-[0-9]+$/],
      ],
    },
  })
  .use(rehypeStringify)
type Node = ReturnType<typeof parser.parse>["children"][number]
type HastNode = {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: HastNode[]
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
function anchorElements(
  root: HastNode,
  custom: (string | undefined)[],
  footnoteScope: string,
  semantic: readonly ProjectedOutline[],
  source: string,
) {
  const anchors: string[] = []
  const headings: { id: string; text: string; depth: number }[] = []
  const indexes: number[] = []
  const placements: { element: HastNode; index: number; headingCount: number }[] = []
  const occupied = new Set<string>()
  const scopedFootnoteLabelId = footnoteLabelId + (footnoteScope ? "--" + footnoteScope : "")
  const text = (node: HastNode): string =>
    node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(text).join("")
  const visit = (node: HastNode) => {
    const properties = node.properties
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
      for (let count = 1; headings.some((heading) => heading.id === id); count++)
        id = `${base}-${count}`
      occupied.add(id)
      headings.push({ id, text: label, depth: Number(node.tagName!.slice(1)) })
      indexes.push(index)
      node.properties = { ...node.properties, id }
      return
    }
    node.children?.forEach(visit)
  }
  visit(root)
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
  const needsIndexes =
    indexes.length !== custom.length || indexes.some((index, position) => index !== position)
  return {
    semanticEntries,
    ...(headings.length ? { headings } : {}),
    ...(anchors.length ? { anchors } : {}),
    ...(needsIndexes && { headingIndexes: { count: custom.length, indexes } }),
  }
}

type Block = Extract<Node, { type: "blockquote" }>["children"][number]

function isBlock(node: Node): node is Block {
  return [
    "blockquote",
    "code",
    "definition",
    "footnoteDefinition",
    "heading",
    "html",
    "list",
    "paragraph",
    "table",
    "thematicBreak",
  ].includes(node.type)
}

type Jsx = {
  bindings?: PropBindings
  type: string
  name?: string | null
  attributes?: { type: string; name?: string; value?: unknown }[]
  children?: unknown[]
  value?: string
}
const calloutLabels: Record<string, string> = {
  info: "Note",
  note: "Note",
  warn: "Warning",
  warning: "Warning",
  error: "Danger",
  danger: "Danger",
  success: "Tip",
  tip: "Tip",
  idea: "Tip",
}

/** String attributes of an element, or null when any attribute is an expression or spread. */
function attributes(node: Jsx) {
  const values: Record<string, string> = {}
  for (const attribute of node.attributes ?? []) {
    if (
      attribute.type !== "mdxJsxAttribute" ||
      typeof attribute.value !== "string" ||
      !attribute.name
    )
      return null
    values[attribute.name] = attribute.value
  }
  return values
}
/** Shape shared by MDX inspection, literal edits and compile-time resolution. */
function bindingAttributes(node: Jsx, topLevel: boolean) {
  if (node.children?.length) return null
  const props = attributes(node)
  if (!props || Object.keys(props).length !== node.attributes?.length) return null
  const only = (...names: string[]) => Object.keys(props).every((key) => names.includes(key))
  if (node.name === "Value" && props.ref && only("ref", "select", "factRevision", "args"))
    return props
  if (
    node.name === "APIReference" &&
    props.entity?.startsWith("api:") &&
    only("entity", "factRevision")
  )
    return props
  if (node.name === "Reference" && props.entity && only("entity", "factRevision")) return props
  if (
    topLevel &&
    node.name === "Include" &&
    node.type === "mdxJsxFlowElement" &&
    ((props.ref && only("ref", "section") && (props.section === undefined || props.section)) ||
      (props.package && props.export && only("package", "export")))
  )
    return props
  return null
}
const blank = (node: Jsx) => node.type === "text" && !node.value?.trim()
/**
 * The items (Step or Tab) a child of their container holds: a block element, or one-line elements the parser joined
 * into a paragraph when they sit on adjacent lines. Null when the child holds anything else.
 */
function itemsOf(node: Jsx, name: string): Jsx[] | null {
  if (node.type === "mdxJsxFlowElement" && node.name === name) return [node]
  if (node.type !== "paragraph") return null
  const inline = ((node.children as Jsx[]) ?? []).filter((child) => !blank(child))
  return inline.length &&
    inline.every((child) => child.type === "mdxJsxTextElement" && child.name === name)
    ? inline
    : null
}
const stepsOf = (node: Jsx) => itemsOf(node, "Step")

/** A Tabs `items` attribute, accepted only as a literal array of strings; undefined when absent. */
function tabItems(node: Jsx): string[] | null | undefined {
  const attribute = node.attributes?.find((item) => item.name === "items")
  if (!attribute) return undefined
  const value = attribute.value as { type?: string; data?: { estree?: Estree } } | undefined
  if (attribute.type !== "mdxJsxAttribute" || value?.type !== "mdxJsxAttributeValueExpression")
    return null
  const expression = value.data?.estree?.body?.[0]?.expression
  if (expression?.type !== "ArrayExpression") return null
  const labels = (expression.elements ?? []).map((element) =>
    element?.type === "Literal" ? element.value : undefined,
  )
  return labels.every((label): label is string => typeof label === "string") ? labels : null
}
/** A Tab's label: its value or title. */
function tabLabel(node: Jsx, fallback?: string) {
  const values = attributes(node)
  if (!values || Object.keys(values).some((key) => key !== "value" && key !== "title")) return null
  return values.title ?? values.value ?? fallback ?? null
}

/** Built-in semantic components. Content may use them without imports. */
export const semanticComponents = [
  "Callout",
  "Steps",
  "Step",
  "Tabs",
  "Tab",
  "CodeGroup",
  "PackageInstall",
  "Changelog",
  "Release",
  "Cards",
  "Card",
  "Accordions",
  "Accordion",
  "Files",
  "Folder",
  "File",
  "TypeTable",
  "Audio",
  "Video",
] as const

/**
 * The semantic components every target can express. Callout takes an optional type (note, warning, danger, tip and
 * their Fumadocs spellings) and title; Steps holds only Step children. Compilation and inspectMdx share this rule.
 */
function supported(node: Jsx) {
  if (node.type !== "mdxJsxFlowElement") return false
  const values = attributes(node)
  if (!values) return false
  if (node.name === "Callout")
    return (
      Object.keys(values).every((key) => key === "title" || key === "type") &&
      (values.type === undefined || Object.hasOwn(calloutLabels, values.type))
    )
  if (node.name === "Steps")
    return (
      Object.keys(values).length === 0 &&
      ((node.children as Jsx[]) ?? []).every(
        (child) =>
          blank(child) ||
          (stepsOf(child)?.every(
            (step) => Object.keys(attributes(step) ?? { x: 1 }).length === 0,
          ) ??
            false),
      )
    )
  return false
}
/** A Card needs a title and may link (`href`) and describe itself (`description`); other attributes are refused. */
function cardOk(node: Jsx) {
  const values = attributes(node)
  return (
    !!values?.title &&
    Object.keys(values).every((key) => key === "title" || key === "href" || key === "description")
  )
}
function accordionOk(node: Jsx) {
  const values = attributes(node)
  return (
    !!values?.title &&
    Object.keys(values).every((key) => key === "title" || key === "id" || key === "value")
  )
}
function releaseOk(node: Jsx) {
  const values = attributes(node)
  if (
    !values?.version?.trim() ||
    node.attributes?.length !== 2 ||
    !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(values.date ?? "")
  )
    return false
  const instant = Date.parse(values.date + "T00:00:00Z")
  return Number.isFinite(instant) && new Date(instant).toISOString().slice(0, 10) === values.date
}

const lists = {
  Changelog: { item: "Release", attributes: [], ok: releaseOk },
  Cards: { item: "Card", attributes: [] as string[], ok: cardOk },
  Accordions: { item: "Accordion", attributes: ["type"], ok: accordionOk },
} as const
function supportedList(node: Jsx): (typeof lists)[keyof typeof lists] | undefined {
  if (node.type !== "mdxJsxFlowElement" || !node.name || !Object.hasOwn(lists, node.name))
    return undefined
  const list = lists[node.name as keyof typeof lists]
  const values = attributes(node)
  if (
    !values ||
    Object.keys(values).some((key) => !(list.attributes as readonly string[]).includes(key))
  )
    return undefined
  if (
    list.item === "Accordion" &&
    values.type !== undefined &&
    values.type !== "single" &&
    values.type !== "multiple"
  )
    return undefined
  const ok = ((node.children as Jsx[]) ?? []).every(
    (child) => blank(child) || (itemsOf(child, list.item)?.every(list.ok) ?? false),
  )
  return ok ? list : undefined
}

/**
 * The Folder and File elements among some children, looking through paragraphs that join one-line elements; null when
 * anything else is there. Children of an inline element are inline already.
 */
function treeEntries(children: Jsx[] | undefined): Jsx[] | null {
  const entries: Jsx[] = []
  for (const child of children ?? []) {
    if (blank(child)) continue
    if (
      (child.type === "mdxJsxFlowElement" || child.type === "mdxJsxTextElement") &&
      (child.name === "Folder" || child.name === "File")
    )
      entries.push(child)
    else if (child.type === "paragraph") {
      const inner = treeEntries(child.children as Jsx[])
      if (!inner) return null
      entries.push(...inner)
    } else return null
  }
  return entries
}
/** A File has a name; a Folder has a name, may be `defaultOpen` (a display hint), and holds Folders and Files. */
function treeEntryOk(node: Jsx): boolean {
  const named = (node.attributes ?? []).every(
    (attribute) =>
      attribute.type === "mdxJsxAttribute" &&
      ((attribute.name === "name" && typeof attribute.value === "string" && !!attribute.value) ||
        (node.name === "Folder" &&
          attribute.name === "defaultOpen" &&
          (attribute.value === null || attribute.value === "true" || attribute.value === "false"))),
  )
  if (!named || !node.attributes?.some((attribute) => attribute.name === "name")) return false
  if (node.name === "File") return treeEntries(node.children as Jsx[])?.length === 0
  return treeEntries(node.children as Jsx[])?.every(treeEntryOk) ?? false
}
const supportedFiles = (node: Jsx) =>
  node.type === "mdxJsxFlowElement" &&
  node.name === "Files" &&
  !node.attributes?.length &&
  (treeEntries(node.children as Jsx[])?.every(treeEntryOk) ?? false)
/** A file tree as nested lists: folders as `name/` holding their entries, files as `name`. */
function treeList(entries: Jsx[]): Node {
  return {
    type: "list",
    ordered: false,
    spread: false,
    children: entries.map((entry) => {
      const name = String(entry.attributes!.find((attribute) => attribute.name === "name")!.value)
      const label = {
        type: "paragraph",
        children: [{ type: "inlineCode", value: entry.name === "Folder" ? `${name}/` : name }],
      }
      const inner = entry.name === "Folder" ? treeEntries(entry.children as Jsx[])! : []
      return {
        type: "listItem",
        spread: false,
        children: [label, ...(inner.length ? [treeList(inner)] : [])],
      }
    }),
  } as unknown as Node
}

type Estree = {
  type: string
  value?: unknown
  computed?: boolean
  key?: Estree
  name?: string
  properties?: Estree[]
  elements?: (Estree | null)[]
  quasis?: { value: { cooked?: string | null } }[]
  expressions?: unknown[]
  body?: { expression?: Estree }[]
}
/** A string, number, boolean or null literal, or a template literal without substitutions; undefined for anything else. */
function literal(node: Estree | undefined): string | number | boolean | null | undefined {
  if (
    node?.type === "Literal" &&
    (node.value === null || ["string", "number", "boolean"].includes(typeof node.value))
  )
    return node.value as string | number | boolean | null
  if (node?.type === "TemplateLiteral" && !node.expressions?.length)
    return node.quasis?.[0]?.value.cooked ?? undefined
  return undefined
}
/** The entries of an object literal with plain keys, or null when it has spreads, computed keys or methods. */
function objectEntries(node: Estree | undefined): [string, Estree][] | null {
  if (node?.type !== "ObjectExpression") return null
  const entries: [string, Estree][] = []
  for (const property of node.properties ?? []) {
    const key =
      property.key?.type === "Identifier"
        ? property.key.name
        : typeof literal(property.key) === "string"
          ? (literal(property.key) as string)
          : undefined
    if (property.type !== "Property" || property.computed || key === undefined || !property.value)
      return null
    entries.push([key, property.value as unknown as Estree])
  }
  return entries
}
type TypeRow = {
  name: string
  type: string
  description: string
  default?: string
  required: boolean
  deprecated: boolean
}
const typeFields = {
  description: "string",
  type: "string",
  typeDescription: "string",
  default: "string",
  required: "boolean",
  deprecated: "boolean",
} as const
/**
 * A TypeTable's rows, read from its `type` attribute without evaluating it: an object literal of names to objects of
 * literal `description`, `type`, `typeDescription`, `default`, `required` and `deprecated`. Null for anything else.
 */
function typeTableRows(node: Jsx): TypeRow[] | null {
  if (
    node.type !== "mdxJsxFlowElement" ||
    node.name !== "TypeTable" ||
    ((node.children as Jsx[]) ?? []).some((child) => !blank(child))
  )
    return null
  const [attribute, ...rest] = node.attributes ?? []
  const value = attribute?.value as { type?: string; data?: { estree?: Estree } } | undefined
  if (
    rest.length ||
    attribute?.type !== "mdxJsxAttribute" ||
    attribute.name !== "type" ||
    value?.type !== "mdxJsxAttributeValueExpression"
  )
    return null
  const rows = objectEntries(value.data?.estree?.body?.[0]?.expression)
  if (!rows) return null
  const result: TypeRow[] = []
  for (const [name, spec] of rows) {
    const fields = objectEntries(spec)
    if (!fields) return null
    const values: Record<string, unknown> = {}
    for (const [key, item] of fields) {
      const expected = typeFields[key as keyof typeof typeFields]
      const read = literal(item)
      if (!expected || typeof read !== expected) return null
      values[key] = read
    }
    result.push({
      name,
      type: String(values.typeDescription ?? values.type ?? ""),
      description: String(values.description ?? ""),
      ...(typeof values.default === "string" ? { default: values.default } : {}),
      required: values.required === true,
      deprecated: values.deprecated === true,
    })
  }
  return result
}
/** The same columns as generated props tables; Default only when some row has one. */
function typeTable(rows: TypeRow[]): Node {
  const defaults = rows.some((row) => row.default !== undefined)
  const text = (value: string) => ({ type: "text", value })
  const code = (value: string) => (value ? [{ type: "inlineCode", value }] : [])
  const cell = (children: unknown[], field?: string) => ({
    type: "tableCell",
    children,
    data: {
      hProperties: field ? { role: "cell", dataDocsTypeField: field } : { role: "columnheader" },
    },
  })
  const head = ["Prop", "Type", "Required", ...(defaults ? ["Default"] : []), "Description"]
  const rowData = { hProperties: { role: "row" } }
  return {
    type: "table",
    data: { hProperties: { dataDocsTypeTable: "", role: "table" } },
    align: head.map(() => null),
    children: [
      { type: "tableRow", data: rowData, children: head.map((label) => cell([text(label)])) },
      ...rows.map((row) => ({
        type: "tableRow",
        data: rowData,
        children: [
          cell(code(row.name), "name"),
          cell(code(row.type), "type"),
          cell([text(row.required ? "Yes" : "No")], row.required ? "required" : "optional"),
          ...(defaults ? [cell(code(row.default ?? ""), "default")] : []),
          cell(
            row.deprecated
              ? [
                  { type: "strong", children: [text("Deprecated.")] },
                  ...(row.description ? [text(` ${row.description}`)] : []),
                ]
              : row.description
                ? [text(row.description)]
                : [],
            "description",
          ),
        ],
      })),
    ],
  } as unknown as Node
}

/** Tabs is checked apart, since its items attribute is an expression the general attribute rule refuses. */
function tabPanels(node: Jsx) {
  if (node.type !== "mdxJsxFlowElement" || node.name !== "Tabs") return
  if (
    (node.attributes ?? []).some(
      (attribute) =>
        attribute.name !== "items" &&
        !(
          attribute.name === "context" &&
          typeof attribute.value === "string" &&
          /^[A-Za-z][A-Za-z0-9._-]*$/.test(attribute.value)
        ),
    )
  )
    return
  const labels = tabItems(node)
  if (labels === null) return
  const panels: { tab: Jsx; title: string }[] = []
  for (const child of (node.children as Jsx[]) ?? []) {
    if (blank(child)) continue
    const tabs = itemsOf(child, "Tab")
    if (!tabs) return
    for (const tab of tabs) {
      const title = tabLabel(tab, labels?.[panels.length])
      if (title === null) return
      panels.push({ tab, title })
    }
  }
  if (
    !labels ||
    labels.length === panels.length ||
    panels.every(({ tab }) => tabLabel(tab) !== null)
  )
    return panels
}

/** The MDX and fenced spellings feed the same code, diagram and equation renderers. */
function literalCode(node: Jsx): Extract<Node, { type: "code" }> | undefined {
  if (
    node.type !== "mdxJsxFlowElement" ||
    !["CodeBlock", "Diff", "Math", "Mermaid"].includes(node.name ?? "")
  )
    return
  const props = attributes(node)
  if (
    !props ||
    Object.keys(props).length !== node.attributes?.length ||
    Object.keys(props).some(
      (key) => key !== "code" && !(key === "language" && node.name === "CodeBlock"),
    )
  )
    return
  const children = (node.children ?? []) as Node[]
  const child = children.length === 1 ? children[0] : undefined
  const code =
    props.code ??
    (child?.type === "code"
      ? child.value
      : child?.type === "paragraph" &&
          child.children.length === 1 &&
          child.children[0]?.type === "text"
        ? child.children[0].value
        : undefined)
  if (code === undefined || (props.code !== undefined && children.length)) return
  const lang =
    node.name === "CodeBlock"
      ? (props.language ?? (child?.type === "code" ? child.lang : undefined))
      : node.name!.toLowerCase()
  if (lang && !/^[a-zA-Z0-9_+#.-]+$/.test(lang)) return
  return { type: "code", value: code, lang, ...(child?.type === "code" && { meta: child.meta }) }
}

/** Every code panel has an authored display name. Keep arbitrary MDX out of this literal projection. */
function codeGroup(node: Jsx) {
  if (node.type !== "mdxJsxFlowElement" || node.name !== "CodeGroup" || node.attributes?.length)
    return
  const children = (node.children ?? []) as Node[]
  if (!children.length) return
  const seen = new Set<string>()
  const panels = []
  for (const child of children) {
    if (child.type !== "code") return
    const label = codeTitle(child.meta) ?? child.lang
    if (!label || seen.has(label)) return
    seen.add(label)
    panels.push({
      type: "mdxJsxFlowElement",
      name: "Tab",
      attributes: [{ type: "mdxJsxAttribute", name: "value", value: label }],
      children: [child],
      position: child.position,
    })
  }
  return { ...node, name: "Tabs", children: panels }
}

/** Expand literal registry names into the same code panels authors can write by hand. */
function packageInstall(node: Jsx) {
  if (node.type !== "mdxJsxFlowElement" || node.name !== "PackageInstall" || node.children?.length)
    return
  const values = attributes(node)
  if (!values?.packages || node.attributes?.length !== 1) return
  const packages = values.packages.trim().split(/\s+/)
  const registryPackage =
    /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*(?:@[a-zA-Z0-9][a-zA-Z0-9._+-]*)?$/
  if (!packages.every((name) => registryPackage.test(name))) return
  const commands = packageInstallCommands(packages)
  const labels = { npm: "npm", pnpm: "pnpm", yarn: "Yarn", bun: "Bun" } as const
  return codeGroup({
    ...node,
    name: "CodeGroup",
    attributes: [],
    children: Object.entries(commands).map(([manager, command]) => ({
      type: "code",
      lang: "sh",
      meta: `title="${labels[manager as keyof typeof commands]}"`,
      value: command,
    })),
  })
}

function semanticMedia(node: Jsx): MediaBlock | undefined {
  if (
    node.type !== "mdxJsxFlowElement" ||
    (node.name !== "Audio" && node.name !== "Video") ||
    node.children?.length
  )
    return
  const values = attributes(node)
  if (
    !values ||
    Object.keys(values).some(
      (key) => !["src", "title", "transcript", "transcriptTitle"].includes(key),
    )
  )
    return
  const { src, title, transcript, transcriptTitle } = values
  const media = {
    type: "media",
    kind: node.name === "Audio" ? "audio" : "video",
    url: src,
    title,
    ...(transcript !== undefined || transcriptTitle !== undefined
      ? { transcript: { url: transcript, title: transcriptTitle } }
      : {}),
  }
  if (isMediaBlock(media)) return media
}

type MediaParagraph = Extract<Node, { type: "paragraph" }> & {
  data: { docsMedia: MediaBlock["kind"] }
}

function mediaParagraph(media: MediaBlock, position?: Node["position"]): MediaParagraph {
  const links = [media, ...(media.transcript ? [media.transcript] : [])]
  return {
    type: "paragraph",
    position,
    data: { docsMedia: media.kind },
    children: links.flatMap(({ url, title }, i): MarkdownInline[] => [
      ...(i ? [{ type: "text" as const, value: " · " }] : []),
      { type: "link", url: mediaUrl(url)!, position, children: [{ type: "text", value: title }] },
    ]),
  }
}
function prepareMediaHtml(node: MediaParagraph) {
  const first = node.children[0] as Extract<MarkdownInline, { type: "link" }>
  node.data.hName = "figure"
  node.data.hChildren = [
    {
      type: "element",
      tagName: node.data.docsMedia,
      properties: {
        controls: true,
        preload: "none",
        ariaLabel: first.children[0]!.type === "text" ? first.children[0]!.value : undefined,
        src: first.url,
      },
      children: [],
    },
    {
      type: "element",
      tagName: "figcaption",
      properties: {},
      children: node.children.map((child) =>
        child.type === "link"
          ? {
              type: "element" as const,
              tagName: "a",
              properties: { href: child.url },
              children: child.children.map((text) => ({
                type: "text" as const,
                value: text.type === "text" ? text.value : "",
              })),
            }
          : { type: "text" as const, value: child.type === "text" ? child.value : "" },
      ),
    },
  ]
}
function mediaLoss(kind: MediaBlock["kind"], source: string, line?: number): ProjectionLoss {
  return {
    target: "markdown",
    kind: "media-player",
    severity: "info",
    source,
    line,
    message: `Rendered the ${kind} player as a file link.`,
  }
}

function componentLoss(node: Node, name: string, source: string): ProjectionLoss {
  if (name === "Audio" || name === "Video")
    return mediaLoss(name === "Audio" ? "audio" : "video", source, node.position?.start.line)
  return {
    target: "markdown",
    kind: "mdx-component",
    severity: "info",
    source,
    line: node.position?.start.line,
    message: `<${name}> uses its static content projection.`,
  }
}
type ProjectedElement = (node: Node, name: string) => void

/** Every node of a projection points at the element it came from, so diagnostics name the page's line. */
function relocate(nodes: readonly Node[], position: Node["position"], original: ReadonlySet<Node>) {
  const visit = (node: { position?: Node["position"]; children?: unknown }) => {
    if (original.has(node as Node)) return
    node.position = position
    if (Array.isArray(node.children)) node.children.forEach(visit)
  }
  nodes.forEach(visit)
  return nodes as Node[]
}

/**
 * A project component: its children compile first, then its declared Markdown projection replaces it. The projection
 * is plain Markdown, so it cannot contain further MDX.
 */
function projectComponent(
  element: Jsx & { position?: Node["position"] },
  inline: boolean,
  components: ComponentRegistry,
  source: string,
  section: string | undefined,
  project: (node: Node) => Node,
  projectInline: (nodes: readonly Node[]) => Node[],
  exampleKind: "example" | "playground" = "example",
): ComponentNode {
  const definition = components.get(element.name!)!
  const location = { source, section, line: element.position?.start.line }
  if (definition.allowsSource && !definition.allowsSource({ kind: "placement", placement: source }))
    throw new DocsError(
      "DOCS_CONTENT_BLOCK_SOURCE",
      `Projection for ${definition.name} does not allow this source.`,
      location,
    )
  const props = componentProps(definition, element.attributes, location)
  if (definition.exampleAssets) {
    if (inline || element.children?.length)
      throw new DocsError(
        "DOCS_EXAMPLE_INVALID",
        "Use a standalone Example reference with no children.",
        location,
      )
    let asset = definition.exampleAssets.get(String(props.ref))
    if (!asset)
      throw new DocsError("DOCS_EXAMPLE_INVALID", "Unknown example: " + props.ref, location)
    if (props.context !== undefined || props.locked !== undefined)
      asset = projectExample(
        {
          ...asset,
          example: {
            ...asset.example,
            contextScope: contentScope(props.context ?? {}, props.locked),
          },
        },
        asset.example.projectionContext ?? {},
      )
    const fallbackSource = asset.source ?? asset.example.source
    const fallbackLosses = asset.fallbackBlocks?.flatMap(blockLosses) ?? []
    if (!source.endsWith(".mdx"))
      fallbackLosses.push({
        target: "markdown",
        kind: "interactive-example",
        severity: "info",
        source,
        line: element.position?.start.line,
        message: "Markdown shows the portable projection of " + asset.example.id + ".",
      })
    const tree = asset.fallbackBlocks
      ? contentBlockTree(asset.fallbackBlocks, undefined, fallbackSource, fallbackLosses).tree
      : parser.parse(asset.markdown)
    if (props.anchor !== undefined && props.outline === undefined)
      throw new DocsError(
        "DOCS_OUTLINE_INVALID",
        "An example anchor needs an outline label.",
        location,
      )
    if (props.outline !== undefined) {
      const carrier = tree.children.find((child) =>
        ["paragraph", "code", "table", "list", "blockquote"].includes(child.type),
      )
      if (!carrier)
        throw new DocsError(
          "DOCS_OUTLINE_INVALID",
          "Add a portable body to locate this example outline.",
          location,
        )
      if ((carrier.data as { docsOutline?: ProjectedOutline } | undefined)?.docsOutline)
        throw new DocsError(
          "DOCS_OUTLINE_INVALID",
          "The example projection already owns this anchor.",
          location,
        )
      Object.assign((carrier.data ??= {}), {
        docsOutline: {
          kind: exampleKind,
          text: props.outline,
          anchor: props.anchor,
        },
      })
    }
    return {
      type: "docsComponent",
      ...(props.outline !== undefined && { exampleOutline: true }),
      name: definition.name,
      example: asset.example,
      props: "{}",
      inline: false,
      island: false,
      fallbackLosses,
      ...(asset.fallbackBlocks && { fallbackSource }),
      children: tree.children,
      content: [],
      position: element.position,
    }
  }
  const raw = (element.children as Node[]) ?? []
  const named = new Map<string, Node[]>()
  const body: Node[] = []
  const content: Node[] = []
  for (const child of raw) {
    const part = child as unknown as Jsx
    if (
      definition.slots &&
      part.type === "mdxJsxFlowElement" &&
      part.name?.startsWith(definition.name + ".")
    ) {
      const name = part.name.slice(definition.name.length + 1)
      if (!definition.slots.includes(name) || named.has(name) || part.attributes?.length)
        throw new DocsError(
          "DOCS_COMPONENT_PROJECTION",
          `Invalid or duplicate slot <${part.name}>.`,
          { ...location, line: child.position?.start.line },
        )
      const nodes = ((part.children as Node[]) ?? []).map(project)
      named.set(name, nodes)
      content.push(...nodes)
    } else {
      const nodes = inline ? projectInline([child]) : [project(child)]
      content.push(...nodes)
      body.push(...nodes)
    }
  }
  for (const child of content) assertProjectedTree(child, source, section)
  const children = inline ? [{ type: "paragraph", children: body } as Node] : body
  const asMarkdown = () => parser.stringify({ type: "root", children } as never).trim()
  let projected: Node[]
  try {
    if (definition.decorative) projected = children
    else if (definition.projection?.semantic) {
      const originals = new Map<LiteralBlock, Node>()
      const toBlocks = (nodes: readonly Node[]) =>
        nodes.map((node) => {
          const block = portableBlock(node, () =>
            parser.stringify({ type: "root", children: [node] } as never).trim(),
          )
          originals.set(block, node)
          return block
        })
      const slots = Object.fromEntries(
        (definition.slots ?? []).map((name) => [name, toBlocks(named.get(name) ?? [])]),
      )
      const result = definition.projection.semantic({
        props: props as never,
        children: toBlocks(children),
        slots,
      })
      if (!isContentTree({ schemaVersion: 1, blocks: result }))
        throw new Error("Expected portable content blocks.")
      const { toNode } = contentNodes(undefined, source, [])
      projected = result.flatMap((block): Node[] => {
        rejectUnscopedBlockAccess(block, source)
        const original = originals.get(block)
        if (original) return [original]
        if (block.type === "markdown") {
          if (block.outline)
            throw new DocsError(
              "DOCS_OUTLINE_INVALID",
              "Use a structured block to contribute a precise outline anchor.",
              { source },
            )
          rejectUnscopedAccess(block.value, source)
          return parser.parse(block.value).children
        }
        if (block.type === "media") {
          const node = mediaParagraph(block)
          if (block.outline) Object.assign(node.data, { docsOutline: block.outline })
          return [node]
        }
        return [toNode(block)]
      })
    } else {
      const callback = definition.projection?.markdown ?? definition.markdown!
      const text = callback({ props: props as never, children: asMarkdown() })
      if (typeof text !== "string")
        throw new Error("markdown projection must return Markdown text.")
      rejectUnscopedAccess(text, source)
      projected = parser.parse(text).children
    }
  } catch (error) {
    throw new DocsError(
      "DOCS_COMPONENT_PROJECTION",
      `<${definition.name}> ${definition.projection?.semantic ? "semantic" : "markdown"} projection failed: ${(error as Error)?.message ?? String(error)}`,
      location,
    )
  }
  if (!definition.decorative && !projected.length)
    throw new DocsError(
      "DOCS_COMPONENT_PROJECTION",
      `<${definition.name}> needs a portable projection or an explicit decorative declaration.`,
      location,
    )
  if (inline) {
    if (projected.length > 1 || projected.some((node) => node.type !== "paragraph"))
      throw new DocsError(
        "DOCS_COMPONENT_PROJECTION",
        `<${definition.name}> is used inside a line, so its projection must be one line of text.`,
        location,
      )
    projected = (projected[0] as { children?: Node[] } | undefined)?.children ?? []
  }
  return {
    type: "docsComponent",
    name: definition.name,
    contentType: definition.contentType,
    bindings: element.bindings,
    props: JSON.stringify(props),
    inline,
    island:
      !!definition.web && definition.activation !== "static" && definition.activation !== "never",
    activation: definition.activation,
    preload: definition.preload,
    children: relocate(projected, element.position, new Set(content)),
    content,
    position: element.position,
  }
}

function projectMdx(
  node: Node,
  source: string,
  section?: string,
  onElement?: ProjectedElement,
  components?: ComponentRegistry,
): Node {
  const project = (child: Node) => projectMdx(child, source, section, onElement, components)
  // Project components used inside a line, at any depth of formatting, such as a badge in a heading.
  const projectInline = (nodes: readonly Node[]): Node[] =>
    nodes.map((child) => {
      const element = child as unknown as Jsx & { position?: Node["position"] }
      if (
        components &&
        element.type === "mdxJsxTextElement" &&
        element.name &&
        components.has(element.name)
      ) {
        onElement?.(child, element.name)
        return projectComponent(
          element,
          true,
          components,
          source,
          section,
          project,
          projectInline,
        ) as unknown as Node
      }
      const children = (child as { children?: Node[] }).children
      return Array.isArray(children) && components
        ? ({ ...child, children: projectInline(children) } as Node)
        : child
    })
  if (components?.size && (node.type === "paragraph" || node.type === "heading"))
    return { ...node, children: projectInline(node.children as Node[]) } as Node
  if (components?.size && node.type === "table")
    return {
      ...node,
      children: node.children.map((row) => ({
        ...row,
        children: row.children.map((cell) => ({
          ...cell,
          children: projectInline(cell.children as Node[]),
        })),
      })),
    } as Node
  function childrenOf(children: Block[]): Block[] {
    const projected = children.map(project)
    // Block projections stay in block positions. Preserve identity for unchanged Markdown source slices.
    return projected.some((child, i) => child !== children[i]) ? (projected as Block[]) : children
  }
  if (node.type === "blockquote" || node.type === "footnoteDefinition") {
    const children = childrenOf(node.children)
    return children === node.children ? node : { ...node, children }
  }
  if (node.type === "list") {
    const items = node.children.map((item) => {
      const children = childrenOf(item.children)
      return children === item.children ? item : { ...item, children }
    })
    return items.some((item, i) => item !== node.children[i]) ? { ...node, children: items } : node
  }
  const original = node as unknown as Jsx
  if (original.type === "mdxJsxFlowElement" && original.name) onElement?.(node, original.name)
  if (
    components &&
    original.type === "mdxJsxFlowElement" &&
    original.name &&
    components.has(original.name)
  )
    return projectComponent(
      original,
      false,
      components,
      source,
      section,
      project,
      projectInline,
    ) as unknown as Node
  if (original.name === "Playground" && components?.get("Example")?.exampleAssets)
    return projectComponent(
      { ...original, name: "Example" },
      false,
      components,
      source,
      section,
      project,
      projectInline,
      "playground",
    ) as unknown as Node
  const code = literalCode(original)
  if (code) return { ...code, position: node.position }
  const element = codeGroup(original) ?? packageInstall(original) ?? original
  const media = semanticMedia(element)
  if (media) return mediaParagraph(media, node.position)
  const rows = typeTableRows(element)
  if (rows) return { ...typeTable(rows), position: node.position } as Node
  if (supportedFiles(element)) {
    const tree = {
      ...treeList(treeEntries(element.children as Jsx[])!),
      position: node.position,
    } as Node
    assertProjectedTree(tree, source, section)
    return tree
  }
  const list = supportedList(element)
  if (list) {
    const disclosure = list.item === "Accordion"
    const group =
      disclosure && attributes(element)?.type !== "multiple"
        ? "docs-disclosure-" + node.position!.start.offset
        : undefined
    const items = (element.children as Jsx[])
      .filter((child) => !blank(child))
      .flatMap((child) => itemsOf(child, list.item)!)
      .map((item) => {
        const values = attributes(item)!
        const title = {
          type: "text" as const,
          value: (list.item === "Release" ? values.version : values.title)!,
        }
        const labelParts: Extract<Node, { type: "paragraph" }>["children"] = [
          list.item === "Card" && values.href
            ? { type: "link", url: values.href, children: [title] }
            : { type: "strong", children: [title] },
        ]
        if (list.item === "Release") {
          onElement?.(item as unknown as Node, "Release")
          labelParts.push(
            { type: "text", value: " — " },
            {
              type: "emphasis",
              data: { hName: "time", hProperties: { dateTime: values.date } },
              children: [{ type: "text", value: values.date! }],
            },
          )
        } else if (values.description)
          labelParts.push({ type: "text", value: " — " + values.description })
        const label = {
          type: "paragraph",
          ...(disclosure && { data: { hName: "summary" } }),
          children: labelParts,
        } as unknown as Node
        const content =
          item.type === "mdxJsxTextElement"
            ? ((item.children as Node[]) ?? []).length
              ? [{ type: "paragraph", children: item.children } as unknown as Node]
              : []
            : (item.children as Node[]).map(project)
        return {
          type: "listItem",
          spread: content.length > 0,
          children: [label, ...content],
          ...(disclosure && {
            data: {
              hName: "details",
              hProperties: {
                ...(group && { name: group }),
                ...(values.id && { dataDocsAnchor: values.id }),
              },
            },
          }),
        }
      })
    const data = disclosure
      ? { hName: "div", hProperties: { dataDocsAccordions: group ? "single" : "multiple" } }
      : list.item === "Card"
        ? { hProperties: { dataDocsCards: "" } }
        : undefined
    const projected = {
      type: "list",
      ...(data && { data }),
      ordered: false,
      spread: items.some((item) => item.spread),
      children: items,
      position: node.position,
    } as unknown as Node
    assertProjectedTree(projected, source, section)
    return projected
  }
  const panels = tabPanels(element)
  if (panels) {
    // The static projection retains every panel. Site adapters can enhance this list in place.
    const preference = element.attributes?.find((attribute) => attribute.name === "context")?.value
    const items = panels.map(({ tab, title }) => {
      const label = {
        type: "paragraph",
        children: [{ type: "strong", children: [{ type: "text", value: title }] }],
      } as unknown as Node
      const content =
        tab.type === "mdxJsxTextElement"
          ? [{ type: "paragraph", children: tab.children } as unknown as Node]
          : (tab.children as Node[]).map(project)
      const value = typeof preference === "string" ? attributes(tab)?.value : undefined
      return {
        type: "listItem",
        spread: true,
        children: [label, ...content],
        ...(value !== undefined && { data: { hProperties: { dataDocsTabValue: value } } }),
      }
    })
    const list = {
      type: "list",
      data: {
        hProperties: {
          dataDocsTabs: "panels",
          ...(typeof preference === "string" && { dataDocsPreference: preference }),
          ...(original.name === "CodeGroup" && { dataDocsCodeTabs: "" }),
          ...(original.name === "PackageInstall" && { dataDocsPackageInstall: "" }),
        },
      },
      ordered: false,
      spread: true,
      children: items,
      position: node.position,
    } as unknown as Node
    assertProjectedTree(list, source, section)
    return list
  }
  if (supported(element) && element.name === "Callout") {
    const values = attributes(element)!
    const children = (node as { children: Node[] }).children.map(project)
    const label = values.title ?? (values.type ? calloutLabels[values.type] : undefined)
    const heading = label
      ? [
          {
            type: "paragraph",
            children: [{ type: "strong", children: [{ type: "text", value: label }] }],
          } as unknown as Node,
        ]
      : []
    if (children.every(isBlock))
      return {
        type: "blockquote",
        data: { hProperties: { dataDocsCallout: "", role: "note" } },
        children: [...heading, ...children] as Block[],
        position: node.position,
      }
  }
  if (supported(element) && element.name === "Steps") {
    const items = (element.children as Jsx[])
      .filter((child) => !blank(child))
      .flatMap((child) => stepsOf(child)!)
      .map((step) => {
        const content =
          step.type === "mdxJsxTextElement"
            ? [{ type: "paragraph", children: step.children } as unknown as Node]
            : (step.children as Node[]).map(project)
        return { type: "listItem", spread: false, children: content }
      })
    const list = {
      type: "list",
      data: { hProperties: { dataDocsSteps: "" } },
      ordered: true,
      start: 1,
      spread: false,
      children: items,
      position: node.position,
    } as unknown as Node
    assertProjectedTree(list, source, section)
    return list
  }
  assertProjectedTree(node, source, section)
  return node
}

function assertProjectedTree(node: Node, source: string, section?: string) {
  function assertProjected(child: {
    type: string
    children?: unknown
    position?: Node["position"]
  }) {
    if (child.type.startsWith("mdx")) {
      throw new DocsError(
        "DOCS_PROJECTION_MISSING",
        "This MDX construct needs a registered text projection.",
        { source, section, line: child.position?.start.line },
      )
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
  /** The last line it spans, such as the last of several adjacent import lines that parse as one block. */
  endLine?: number
  /** Original UTF-16 source span, when requested by a source editor. */
  range?: { start: number; end: number }
  /** Literal JSX attributes when every attribute is static and sourceRanges was requested. */
  literalAttributes?: Record<string, string | true>
  /** Whether compilation can project it to every target today. */
  supported: boolean
}

/** Discover graph reads using the same syntax tree as projection. Code is literal unless it opts into docs-values. */
export function markdownDependencies(text: string, file: string) {
  const result = { facts: false, includes: false }
  const mdxFile = file.endsWith(".mdx")
  const possibleFacts =
    /\{\{entity[.:]/.test(text) ||
    (mdxFile && /<(?:Value|Reference|APIReference)\b|ref\(\s*["']entity[.:]/.test(text))
  const possibleIncludes = mdxFile && /<Include\b/.test(text)
  if (!possibleFacts && !possibleIncludes) return result
  // Native inputs have their own structured compiler; keep their earlier conservative dependency handling.
  if (!mdxFile && !file.endsWith(".md")) return { facts: possibleFacts, includes: false }
  const token = (value: string | undefined) =>
    typeof value === "string" && /\{\{entity[.:]/.test(value)
  function visit(node: Jsx & { meta?: string; url?: string }) {
    if (
      node.type === "text" ||
      (node.type === "code" && /(?:^|\s)docs-values(?:\s|$)/.test(node.meta ?? ""))
    ) {
      if (token(node.value)) result.facts = true
    }
    if (token(node.url)) result.facts = true
    if (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") {
      if (node.name === "Include") result.includes = true
      if (node.name === "Value" || node.name === "Reference" || node.name === "APIReference")
        result.facts = true
      for (const attribute of node.attributes ?? []) {
        const expression = attribute.value as { type?: string; value?: string } | undefined
        if (
          expression?.type === "mdxJsxAttributeValueExpression" &&
          /^\s*ref\(\s*["']entity[.:]/.test(expression.value ?? "")
        )
          result.facts = true
      }
    }
    for (const child of node.children ?? []) visit(child as Jsx)
  }
  try {
    visit((mdxFile ? parseMdx(text) : parser.parse(text)) as Jsx)
  } catch {
    // Let the normal compiler report malformed syntax at its original source location.
    return { facts: possibleFacts, includes: possibleIncludes }
  }
  return result
}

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
  function visit(
    node: Jsx & {
      position?: {
        start: { line: number; offset?: number }
        end: { line: number; offset?: number }
      }
    },
    insideSteps = false,
    item?: (node: Jsx) => boolean,
    topLevel = false,
  ) {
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
          !!bindingAttributes(node, topLevel) ||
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
          visit(child as never, false, (part) => {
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
            visit({ ...entry, children: [] } as never, false, () => true)
            if (entry.name === "Folder") walk(treeEntries(entry.children as Jsx[])!)
          })
        walk(treeEntries(node.children as Jsx[])!)
        return
      }
      const list = supportedList(node)
      if (list) {
        for (const child of (node.children as Jsx[]) ?? [])
          for (const entry of itemsOf(child, list.item) ?? []) visit(entry as never, false, list.ok)
        return
      }
      if (supported(node) && node.name === "Steps") {
        for (const child of (node.children as Jsx[]) ?? [])
          for (const step of stepsOf(child) ?? []) visit(step as never, true)
        return
      }
      const panels = tabPanels(node)
      if (panels) {
        for (const { tab } of panels) visit(tab as never, false, () => true)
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
        supported: false,
      })
    }
    if (Array.isArray(node.children)) node.children.forEach((child) => visit(child as never))
  }
  for (const node of parseMdx(text).children) visit(node as never, false, undefined, true)
  return constructs
}

/**
 * Links and link definitions in Markdown or MDX, from the syntax tree, so text inside code is never mistaken for a
 * link. Includes the destinations of semantic cards and media. Lines account for removed frontmatter.
 */
export function markdownLinks(
  text: string,
  options: { mdx?: boolean; lineOffset?: number; sourceRanges?: boolean } = {},
) {
  type Position = { start: { line: number; offset: number }; end: { offset: number } }
  type Range = { start: number; end: number }
  const links: {
    url: string
    line?: number
    image?: true
    media?: true
    range?: Range
    pathRange?: Range
  }[] = []
  const lineOf = (position?: Position) =>
    position ? position.start.line + (options.lineOffset ?? 0) : undefined
  function destination(position: Position, kind: string) {
    const start = position.start.offset
    const source = text.slice(start, position.end.offset)
    if (kind === "attribute" || kind === "media") {
      const prefix = /^(?:href|src|transcript)\s*=\s*(["'])/.exec(source)
      if (prefix && source.endsWith(prefix[1]!))
        return { start: start + prefix[0].length, end: position.end.offset - 1 }
      return
    }
    const events = postprocess(
      parse()
        .document()
        .write(preprocess()(source, undefined, true)),
    )
    const type = kind === "definition" ? "definitionDestinationString" : "resourceDestinationString"
    // Nested images precede their enclosing link's destination in the token stream.
    const token = events.findLast(([event, token]) => event === "enter" && token.type === type)?.[1]
    if (token) return { start: start + token.start.offset, end: start + token.end.offset }
  }
  function pathRange(range: Range, url: string, kind: string) {
    const split = url.search(/[?#]/)
    if (split < 0) return range
    const path = url.slice(0, split)
    const raw = text.slice(range.start, range.end)
    if (raw === url) return { start: range.start, end: range.start + split }
    // Count decoded characters only up to the path boundary. The query and fragment stay verbatim in the source.
    const token = /&(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][\da-z]{0,30});|\\[!-/:-@[-`{-~]|[\s\S]/giy
    let decoded = ""
    while (decoded.length < path.length) {
      const match = token.exec(raw)
      if (!match) return
      if (
        (kind === "attribute" || kind === "media") &&
        match[0].startsWith("\\") &&
        match[0].length === 2
      ) {
        decoded += "\\"
        token.lastIndex--
      } else decoded += decodeString(match[0])
    }
    if (decoded === path) return { start: range.start, end: range.start + token.lastIndex }
  }
  const definitions = new Map<string, (typeof links)[number]>()
  const imageReferences = new Set<string>()
  function record(url: string, kind: string, position?: Position) {
    const range = options.sourceRanges && position ? destination(position, kind) : undefined
    const path = range && pathRange(range, url, kind)
    const link = {
      url,
      line: lineOf(position),
      ...(kind === "image" && { image: true as const }),
      ...(kind === "media" && { media: true as const }),
      ...(range && { range }),
      ...(path && { pathRange: path }),
    }
    links.push(link)
    return link
  }
  function visit(node: {
    type: string
    identifier?: string
    url?: string
    name?: string
    attributes?: (NonNullable<Jsx["attributes"]>[number] & { position?: Position })[]
    children?: unknown[]
    position?: Position
  }) {
    if (
      (node.type === "link" || node.type === "definition" || node.type === "image") &&
      node.url !== undefined
    ) {
      const link = record(node.url, node.type, node.position)
      if (node.type === "definition" && node.identifier && !definitions.has(node.identifier))
        definitions.set(node.identifier, link)
    }
    if (node.type === "imageReference" && node.identifier) imageReferences.add(node.identifier)
    if (
      (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
      node.name === "Card"
    ) {
      const href = node.attributes?.find(
        (attribute) => attribute.type === "mdxJsxAttribute" && attribute.name === "href",
      )
      if (typeof href?.value === "string") record(href.value, "attribute", href.position)
    }
    if (semanticMedia(node))
      for (const attr of node.attributes ?? []) {
        if (typeof attr.value === "string" && (attr.name === "src" || attr.name === "transcript"))
          record(attr.value, attr.name === "src" ? "media" : "attribute", attr.position)
      }
    if (Array.isArray(node.children))
      node.children.forEach((child) => visit(child as Parameters<typeof visit>[0]))
  }
  visit((options.mdx ? parseMdx(text) : parser.parse(text)) as never)
  for (const id of imageReferences) {
    const link = definitions.get(id)
    if (link) link.image = true
  }
  return links
}

export type ResolveLink = (source: string, url: string) => string
/** A site link or asset URL after resolving relative document links. */
export interface SiteLink {
  url: string
  line?: number
  image?: true
  media?: true
}
/** Typed template content follows the same literal-attribute path as authored MDX. */
export function bindingMarkup(content: import("./model.js").SemanticContent) {
  const attr = (key: string, value: string) =>
    " " +
    key +
    '="' +
    value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;") +
    '"'
  if ("include" in content) {
    const target = content.include
    const attributes =
      "package" in target
        ? attr("package", target.package) + attr("export", target.export)
        : attr("ref", target.scope + "/" + target.id) +
          (target.section ? attr("section", target.section) : "")
    return "<Include" + attributes + " />"
  }
  const { entity, select, factRevision } = content.reference
  const pin = factRevision === undefined ? "" : attr("factRevision", factRevision)
  return select === undefined
    ? "<Reference" + attr("entity", entity) + pin + " />"
    : "<Value" + attr("ref", entity) + attr("select", select) + pin + " />"
}
export interface PackageInclude {
  package: string
  export: string
}
export interface IncludedMarkdown {
  /** A consuming host may mount an upstream route at a different local placement. */
  mountLink?: (href: string) => string | undefined
  markdown: string
  provenance: import("./model.js").Provenance[]
  reference?: import("./semantic.js").ExternalReference
  references?: readonly import("./semantic.js").ExternalReference[]
  derivedFrom?: string
  dependencyContext?: import("./semantic.js").Context
  losses?: readonly ProjectionLoss[]
  url?: string
}
export type ResolvePackageInclude = (
  target: PackageInclude,
  context: Record<string, string>,
  source: string,
) => Promise<IncludedMarkdown>

export type ResolveDocumentInclude = (
  target: { ref: string; section?: string },
  context: Record<string, string>,
  source: string,
) => Promise<IncludedMarkdown>

export type ResolveMdxFact = (
  entity: string,
  selector: string | undefined,
  pin: string | undefined,
  context: Record<string, string>,
  source: string,
) => {
  entity: string
  text: string
  url?: string
  provenance: IncludedMarkdown["provenance"]
  reference?: IncludedMarkdown["reference"]
  context?: IncludedMarkdown["dependencyContext"]
}

/** Resolve complete block elements from the MDX tree. Published text enters as ordinary Markdown. */
/** Recognize scope delimiters only in ordinary top-level Markdown paragraphs. Code and quoted examples stay literal. */
function markdownScopes(text: string, tree: ReturnType<typeof parser.parse>, source: string) {
  type Scope = import("./model.js").ContentScope
  const scopes = new WeakMap<object, Scope>()
  if (!/^:::scope[ \t]/m.test(text)) return scopes
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? []
  const markers = new Set<number>()
  for (const node of tree.children)
    if (node.type === "paragraph" && node.position) {
      for (const part of node.children)
        if (part.type === "text" && part.position)
          for (let line = part.position.start.line; line <= part.position.end.line; line++)
            if (/^:::(?:scope[ \t]|example[ \t]|[ \t]*(?:\r?\n)?$)/.test(lines[line - 1]!))
              markers.add(line - 1)
    }
  const output: typeof tree.children = []
  const stack: Scope[] = []
  let start = 0,
    byteOffset = 0,
    expectClose = false
  function flush(end: number) {
    if (start >= end) return
    const segment = lines.slice(start, end).join("")
    const block = parser.parse(segment)
    function relocate(node: { position?: Node["position"]; children?: unknown }) {
      if (node.position)
        for (const point of [node.position.start, node.position.end]) {
          point.line += start
          if (point.offset !== undefined) point.offset += byteOffset
        }
      if (Array.isArray(node.children)) node.children.forEach(relocate)
    }
    for (const node of block.children) {
      relocate(node)
      if (stack.length) scopes.set(node, stack.at(-1)!)
      output.push(node)
    }
    byteOffset += segment.length
  }
  for (const index of markers) {
    const marker = lines[index]!.trimEnd()
    if (marker.startsWith(":::example")) {
      expectClose = true
      continue
    }
    if (marker === ":::" && expectClose) {
      expectClose = false
      continue
    }
    if (marker === ":::" && !stack.length) continue
    flush(index)
    if (marker === ":::") stack.pop()
    else {
      const values: Record<string, string> = Object.create(null)
      let locked: string[] | undefined
      let rest = marker.slice(8).trim()
      while (rest) {
        const pair = /^([a-zA-Z][\w.-]*)=("(?:[^"\\]|\\.)*")(?:\s+|$)/.exec(rest)
        if (!pair)
          throw new DocsError("DOCS_CONTEXT_SCOPE", "Expected quoted scope fields.", {
            source,
            line: index + 1,
          })
        const field = pair[1]!
        let value: string
        try {
          value = JSON.parse(pair[2]!)
        } catch {
          throw new DocsError("DOCS_CONTEXT_SCOPE", "Invalid quoted scope value.", {
            source,
            line: index + 1,
          })
        }
        if (field === "locked")
          locked = value
            .split(",")
            .map((key) => key.trim())
            .filter(Boolean)
        else values[field] = value
        rest = rest.slice(pair[0].length)
      }
      try {
        stack.push(mergeContentScope(stack.at(-1), contentScope(values, locked)))
      } catch (error) {
        if (error instanceof DocsError)
          throw new DocsError(error.code, error.message, {
            ...error.location,
            source,
            line: index + 1,
          })
        throw error
      }
    }
    start = index + 1
    byteOffset += lines[index]!.length
  }
  if (stack.length)
    throw new DocsError("DOCS_CONTEXT_SCOPE", "Unclosed Markdown context scope.", {
      source,
      line: lines.length,
    })
  flush(lines.length)
  tree.children = output
  return scopes
}
export async function prepareIncludes(
  text: string,
  source: string,
  level: number,
  context: Record<string, string>,
  resolve?: ResolvePackageInclude,
  resolveDocument?: ResolveDocumentInclude,
  resolveFact?: ResolveMdxFact,
  components?: ComponentRegistry,
  readValue?: (
    ref: ValueReference,
    line?: number,
    context?: Record<string, string>,
  ) => import("./content-schema.js").JsonValue,
  plainMarkdown = false,
  authorizeBinding?: (component: string, key: string, line?: number) => void,
) {
  const tree = plainMarkdown ? parser.parse(text) : parseMdx(text)
  const scopes = plainMarkdown ? markdownScopes(text, tree, source) : undefined
  const receipts: IncludedMarkdown[] = []
  function bind(node: Node, inherited?: import("./model.js").ContentScope): Node {
    const scope = scopes?.get(node) ?? inherited
    const element = node as Jsx
    if (
      plainMarkdown &&
      node.type === "paragraph" &&
      node.children.length === 1 &&
      node.children[0]?.type === "text"
    ) {
      const directive = /^:::example[ \t]+([^\s]+)[ \t]*\n:::[ \t]*$/.exec(node.children[0].value)
      if (directive) {
        if (!components?.get("Example")?.exampleAssets?.has(directive[1]!))
          throw new DocsError("DOCS_EXAMPLE_INVALID", "Unknown example: " + directive[1], {
            source,
            line: node.position?.start.line,
          })
        const synthetic = {
          type: "mdxJsxFlowElement",
          name: "Example",
          attributes: [
            { type: "mdxJsxAttribute", name: "ref", value: directive[1] },
            ...(scope
              ? [
                  {
                    type: "mdxJsxAttribute",
                    name: "context",
                    value: {
                      type: "mdxJsxAttributeValueExpression",
                      value: JSON.stringify(scope.values),
                    },
                  },
                  {
                    type: "mdxJsxAttribute",
                    name: "locked",
                    value: {
                      type: "mdxJsxAttributeValueExpression",
                      value: JSON.stringify(scope.locked ?? []),
                    },
                  },
                ]
              : []),
          ],
          children: [],
          position: node.position,
        }
        return projectMdx(synthetic as Node, source, undefined, undefined, components)
      }
    }
    const name = element.name
    const line = node.position?.start.line
    if (readValue) {
      const project = (text: string) =>
        interpolateValues(text, (ref) => readValue(ref, line, scope?.values), { source, line })
      if (node.type === "text") node.value = project(node.value)
      if (node.type === "link" || node.type === "image" || node.type === "definition")
        node.url = project(node.url)
      if (node.type === "code" && /(?:^|\s)docs-values(?:\s|$)/.test(node.meta ?? ""))
        node.value = project(node.value)
      for (const attr of element.attributes ?? []) {
        if (attr.name?.startsWith("bind:")) {
          const ref = typeof attr.value === "string" && parseValueReference(attr.value)
          if (!ref || ref.kind !== "context" || ref.select)
            throw new DocsError("DOCS_VALUE_BINDING", "Bind requires a writable context key.", {
              source,
              line,
            })
          authorizeBinding?.(name ?? "", ref.key, line)
          const prop = attr.name.slice(5)
          const bindings = (element.bindings ??= Object.create(null))
          bindings[prop] = { key: ref.key, writable: true }
          attr.name = prop
          attr.value = {
            type: "mdxJsxAttributeValueExpression",
            value: JSON.stringify(readValue(ref, line)),
          }
          continue
        }
        const expression = attr.value as { type?: string; value?: string } | undefined
        if (
          expression?.type !== "mdxJsxAttributeValueExpression" ||
          typeof expression.value !== "string"
        )
          continue
        const literal = /^ref\(\s*("(?:[^"\\]|\\.)*")\s*(?:,\s*([\s\S]+?))?\s*\)$/.exec(
          expression.value.trim(),
        )
        if (!literal) continue
        let reference = parseValueReference(JSON.parse(literal[1]!))
        if (!reference)
          throw new DocsError(
            "DOCS_VALUE_REFERENCE",
            "Invalid value expression " + expression.value,
            { source, line },
          )
        if (literal[2] !== undefined) {
          if (reference.kind !== "compute" || reference.args !== undefined)
            throw new DocsError(
              "DOCS_VALUE_REFERENCE",
              "Only a compute reference accepts JSON arguments.",
              { source, line },
            )
          try {
            reference = { ...reference, args: JSON.parse(literal[2]) }
          } catch {
            throw new DocsError(
              "DOCS_VALUE_REFERENCE",
              "Expected literal JSON computation arguments.",
              { source, line },
            )
          }
        }
        if (reference.kind === "context" && !reference.select && attr.name)
          (element.bindings ??= Object.create(null))[attr.name] = {
            key: reference.key,
            writable: false,
          }
        expression.value = JSON.stringify(readValue(reference, line))
      }
    }
    if (
      name &&
      !components?.has(name) &&
      (name === "Reference" || name === "APIReference" || name === "Value") &&
      element.type.startsWith("mdxJsx")
    ) {
      const props = bindingAttributes(element, false)
      const key = name === "Value" ? "ref" : "entity"
      if (!props)
        throw new DocsError("DOCS_CONTENT_REFERENCE", "Expected literal " + name + " attributes.", {
          source,
          line: node.position?.start.line,
        })
      let reference = name === "Value" && parseValueReference(props[key]!)
      if (props.args !== undefined) {
        if (
          !reference ||
          reference.kind !== "compute" ||
          reference.args !== undefined ||
          props.factRevision !== undefined
        )
          throw new DocsError(
            "DOCS_VALUE_REFERENCE",
            "Expected args on a registered compute reference.",
            { source, line },
          )
        try {
          reference = { ...reference, args: JSON.parse(props.args) }
        } catch {
          throw new DocsError("DOCS_VALUE_REFERENCE", "Expected JSON computation arguments.", {
            source,
            line,
          })
        }
      }
      if (name === "Value" && props[key]?.startsWith("compute(") && !reference)
        throw new DocsError("DOCS_VALUE_REFERENCE", "Invalid computation reference.", {
          source,
          line,
        })
      if (reference && readValue && props.factRevision === undefined) {
        const output = readValue(
          props.select === undefined ? reference : { ...reference, select: props.select },
          line,
        )
        if (output !== null && typeof output === "object")
          throw new DocsError("DOCS_VALUE_TYPE", "Select a scalar field for text.", {
            source,
            line,
          })
        const child = { type: "text", value: String(output) }
        return (
          element.type === "mdxJsxFlowElement" ? { type: "paragraph", children: [child] } : child
        ) as Node
      }
      if (!resolveFact)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "This host cannot resolve " + props[key] + ".",
          { source, line: node.position?.start.line },
        )
      const fact = resolveFact(
        props[key],
        name === "Value" ? (props.select ?? "") : undefined,
        props.factRevision,
        context,
        source,
      )
      receipts.push({
        markdown: "",
        provenance: fact.provenance,
        ...(fact.reference
          ? { reference: fact.reference }
          : {
              derivedFrom: fact.entity,
              ...(fact.context && { dependencyContext: fact.context }),
            }),
      })
      const child = fact.url
        ? {
            type: "link" as const,
            url: fact.url,
            children: [{ type: "text" as const, value: fact.text }],
          }
        : { type: "text" as const, value: fact.text }
      return (
        element.type === "mdxJsxFlowElement" ? { type: "paragraph", children: [child] } : child
      ) as Node
    }
    if ("children" in node && Array.isArray(node.children))
      node.children = node.children.map((child) => bind(child, scope)) as typeof node.children
    return node
  }
  tree.children = tree.children.map((node) => bind(node) as typeof node)
  const blocks: typeof tree.children = []
  for (const node of tree.children) {
    const element = node as Jsx
    if (
      element.type !== "mdxJsxFlowElement" ||
      element.name !== "Include" ||
      components?.has("Include")
    ) {
      blocks.push(node)
      continue
    }
    const at = { source, line: node.position?.start.line }
    const props = bindingAttributes(element, true)
    let result: IncludedMarkdown
    if (props?.ref) {
      if (!resolveDocument)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "This host cannot compose local document references.",
          at,
        )
      result = await resolveDocument({ ref: props.ref, section: props.section }, context, source)
    } else if (props?.package) {
      if (!resolve)
        throw new DocsError(
          "DOCS_CONTENT_REFERENCE",
          "Declare the package and its publication pin in packageIncludes.",
          at,
        )
      result = await resolve({ package: props.package, export: props.export }, context, source)
    } else
      throw new DocsError(
        "DOCS_CONTENT_REFERENCE",
        "Include expects literal ref and optional section, or package and export.",
        at,
      )
    rejectUnscopedAccess(result.markdown, source)
    const included = parser.parse(result.markdown)
    const headings = included.children.filter((child) => child.type === "heading")
    const shift = Math.max(0, level + 1 - Math.min(...headings.map((h) => h.depth)))
    for (const h of headings) {
      if (h.depth + shift > 6)
        throw new DocsError(
          "DOCS_FRAGMENT_HEADING",
          "The included heading hierarchy exceeds six levels here.",
          at,
        )
      h.depth = (h.depth + shift) as typeof h.depth
    }
    function scope(child: {
      type: string
      identifier?: string
      label?: string | null
      url?: string
      children?: unknown[]
    }) {
      if (child.identifier) {
        child.identifier = "include-" + receipts.length + "-" + child.identifier
        child.label = child.identifier
      }
      if (child.url && !/^[a-z][a-z0-9+.-]*:/i.test(child.url)) {
        const mounted = result.mountLink?.(child.url)
        if (mounted !== undefined) child.url = mounted
        else {
          if (!result.url)
            throw new DocsError(
              "DOCS_CONTENT_REFERENCE",
              "Configure the upstream site URL to resolve included links.",
              at,
            )
          const url = new URL(child.url, new URL(result.url, "https://docs.invalid"))
          child.url =
            result.url.startsWith("/") && url.origin === "https://docs.invalid"
              ? url.pathname + url.search + url.hash
              : url.href
        }
      }
      child.children?.forEach((item) => scope(item as typeof child))
    }
    included.children.forEach(scope)
    receipts.push(result)
    blocks.push(...included.children)
  }
  tree.children = blocks
  return { tree, receipts }
}

export function compileMarkdown(
  text: string,
  source: string,
  section?: string,
  headingLevel = 1,
  resolveLink?: ResolveLink,
  footnoteScope?: string,
  components?: ComponentRegistry,
  preparedTree?: ReturnType<typeof parseMdx>,
  renderPlan = false,
) {
  rejectUnscopedAccess(text, source)
  const isMdx = source.endsWith(".mdx")
  const tree = preparedTree ?? (isMdx ? parseMdx(text) : parser.parse(text))
  const losses: ProjectionLoss[] = []
  const origins = renderPlan
    ? new Map<number, import("./render-plan.js").SemanticRenderOrigin>()
    : undefined
  if (isMdx) {
    tree.children = tree.children.map((node) =>
      projectMdx(
        node,
        source,
        section,
        (child, name) => {
          if (origins && child.position?.start.offset !== undefined) {
            // Preserve display metadata for built-ins. URL-bearing nodes take their resolved values from sanitized HAST.
            const literal = attributes(child as Jsx)
            const props =
              literal &&
              Object.fromEntries(
                Object.entries(literal).filter(([key]) =>
                  ["type", "title", "groupId", "packages"].includes(key),
                ),
              )
            origins.set(child.position.start.offset, {
              name,
              ...(props && Object.keys(props).length && { props }),
            })
          }
          const component = components?.get(name)
          if (!component) losses.push(componentLoss(child, name, source))
          else if (
            (component.web &&
              component.activation !== "static" &&
              component.activation !== "never") ||
            component.exampleAssets
          )
            losses.push({
              target: "markdown",
              kind: "mdx-component",
              severity: "info",
              source,
              line: child.position?.start.line,
              message: `<${name}> is interactive on the web; Markdown shows its text projection.`,
            })
        },
        components,
      ),
    )
  }
  const compiled = compileTree(text, source, tree, {
    section,
    headingLevel,
    resolveLink,
    footnoteScope,
    losses,
    reprint: isMdx || preparedTree !== undefined,
    origins,
  })
  const islands = new Map<string, Omit<NonNullable<Artifact["islands"]>[number], "name">>()
  const embeddedExamples: NonNullable<ComponentNode["example"]>[] = []
  const collect = (node: {
    type: string
    example?: ComponentNode["example"]
    name?: string
    island?: boolean
    position?: Node["position"]
    children?: unknown
  }) => {
    const offset = node.position?.start.offset
    if (node.example)
      embeddedExamples.push({ ...node.example, ...(offset !== undefined && { offset }) })
    if (node.type === "docsComponent" && node.island && !islands.has(node.name!)) {
      const { web, framework, activation, preload } = components!.get(node.name!)!
      if (!web) return
      const executable =
        typeof web === "string"
          ? { module: web }
          : web.kind === "package-module"
            ? { module: web.specifier, packageModule: true as const, export: web.export }
            : { module: web.path, export: web.export }
      islands.set(node.name!, {
        ...executable,
        ...(framework && framework !== "solid" && { framework }),
        ...(offset !== undefined && { offset }),
        ...(activation && { activation }),
        ...(preload && { preload }),
      })
    }
    if (Array.isArray(node.children)) node.children.forEach(collect)
    if (node.type === "docsComponent")
      (node as unknown as ComponentNode).content.forEach(collect as never)
  }
  if (components) tree.children.forEach(collect as never)
  return {
    ...compiled,
    ...(embeddedExamples.length && { embeddedExamples }),
    ...(islands.size
      ? {
          islands: [...islands]
            .sort(([a], [b]) => (a < b ? -1 : 1))
            .map(([name, island]) => ({ name, ...island })),
        }
      : {}),
  }
}

function prepareProjection(
  text: string,
  source: string,
  tree: ReturnType<typeof parser.parse>,
  {
    section,
    headingLevel = 1,
    resolveLink,
    footnoteScope = "",
    losses = [],
    reprint = false,
    origins,
  }: {
    section?: string
    headingLevel?: number
    resolveLink?: ResolveLink
    footnoteScope?: string
    losses?: ProjectionLoss[]
    reprint?: boolean
    origins?: ReadonlyMap<number, import("./render-plan.js").SemanticRenderOrigin>
  } = {},
) {
  let changed = reprint
  // Raw HTML stays in Markdown but the sanitizer removes it from web output; record that instead of losing it silently.
  const links: SiteLink[] = []
  const definitions = new Map<string, string>()
  const references: { id: string; image: boolean; line?: number }[] = []
  const footnotes = new Map<string, { identifier?: string }[]>()
  function recordLink(url: string, image: boolean, line?: number, media = false) {
    const localImage = image && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)
    if (
      localImage ||
      (url.startsWith("/") && !url.startsWith("//")) ||
      (!image && /^[?#]/.test(url))
    )
      links.push({
        url,
        ...(line !== undefined && { line }),
        ...(image && { image: true }),
        ...(media && { media: true }),
      })
  }
  function visit(
    node: {
      type: string
      identifier?: string
      label?: string | null
      url?: string
      value?: string
      children?: unknown
      position?: { start: { line: number } }
    },
    mediaSource = false,
    linkSource = source,
  ) {
    if (node.type === "docsComponent") {
      const component = node as unknown as ComponentNode
      losses.push(...(component.fallbackLosses ?? []))
      linkSource = component.fallbackSource ?? linkSource
    }
    if (
      node.identifier !== undefined &&
      (node.type === "footnoteReference" || node.type === "footnoteDefinition")
    ) {
      const identifier = node.identifier
      const nodes = footnotes.get(identifier) ?? []
      nodes.push(node)
      footnotes.set(identifier, nodes)
      if (footnoteScope) {
        node.label = footnoteScope + "--" + (node.label ?? identifier)
        node.identifier = footnoteScope + "--" + identifier
        changed = true
      }
    }
    if (node.type === "html" && node.value?.trim() && !isBreakTag(node.value))
      losses.push({
        target: "web",
        kind: "raw-html",
        severity: "warning",
        source,
        line: node.position?.start.line,
        message: `Raw HTML ${JSON.stringify(node.value.trim().slice(0, 40))} is removed from web output. Use Markdown or a registered component.`,
      })
    if (resolveLink && node.url !== undefined) {
      let next: string
      try {
        next = resolveLink(linkSource, node.url)
      } catch (error) {
        // The resolver knows the file but not where the link is; add the line it was found on.
        if (error instanceof DocsError && error.location.line === undefined && node.position)
          throw new DocsError(error.code, error.message, {
            ...error.location,
            line: node.position.start.line,
          })
        throw error
      }
      if (next !== node.url) {
        node.url = next
        changed = true
      }
    }
    const line = node.position?.start.line
    if (node.type === "definition" && node.identifier && node.url !== undefined) {
      if (!definitions.has(node.identifier)) definitions.set(node.identifier, node.url)
    } else if (
      (node.type === "imageReference" || node.type === "linkReference") &&
      node.identifier
    ) {
      references.push({ id: node.identifier, image: node.type === "imageReference", line })
    } else if (node.url) recordLink(node.url, node.type === "image", line, mediaSource)
    const player = node.type === "paragraph" && (node as MediaParagraph).data?.docsMedia
    if (Array.isArray(node.children))
      node.children.forEach((child, index) => visit(child, !!player && index === 0, linkSource))
    if (player) prepareMediaHtml(node as MediaParagraph)
  }
  // Fumadocs' custom heading ids: `## Install the CLI [#install]` reads "Install the CLI" with the anchor `install`.
  const custom: (string | undefined)[] = []
  const outline = new Map<number, ProjectedOutline>()
  type ProjectionNode = {
    type: string
    children?: unknown
    position?: Node["position"]
    inline?: boolean
    data?: {
      hProperties?: Record<string, unknown>
      docsOutline?: ProjectedOutline
    }
  }
  const semantic: { outline: ProjectedOutline; node: ProjectionNode }[] = []
  const customId = (node: ProjectionNode) => {
    const item = node.data?.docsOutline
    if (
      item !== undefined &&
      (!item ||
        typeof item.kind !== "string" ||
        !item.kind.trim() ||
        (item.text !== undefined && (typeof item.text !== "string" || !item.text.trim())) ||
        (item.parent !== undefined && (typeof item.parent !== "string" || !item.parent.trim())) ||
        (item.reference !== undefined &&
          (typeof item.reference !== "string" || !item.reference.trim())) ||
        (item.anchor !== undefined &&
          (typeof item.anchor !== "string" || !/^[\p{L}\p{N}_-]+$/u.test(item.anchor))) ||
        (item.level !== undefined &&
          (!Number.isSafeInteger(item.level) || item.level < 1 || item.level > 6)))
    )
      throw new DocsError("DOCS_OUTLINE_INVALID", "Invalid outline block contribution.", {
        source,
        section,
      })
    if (node.type !== "heading" && item) {
      if (!item.text)
        throw new DocsError(
          "DOCS_OUTLINE_INVALID",
          "A non-heading outline block must have a label.",
          { source, section },
        )
      const properties = (node.data!.hProperties ??= {})
      properties.dataDocsOutlineIndex = semantic.length
      semantic.push({ outline: item, node })
    }
    if (node.type === "heading") {
      const last = (node.children as { type: string; value?: string }[] | undefined)?.at(-1)
      const match =
        last?.type === "text" ? /\s*\[#([\p{L}\p{N}_-]+)\]\s*$/u.exec(last.value ?? "") : null
      if (match) {
        last!.value = last!.value!.slice(0, match.index)
        changed = true
      }
      const data = (node.data ??= {})
      const properties = (data.hProperties ??= {})
      if (data.docsOutline) outline.set(custom.length, data.docsOutline)
      properties.dataDocsHeadingIndex = custom.length
      custom.push(match?.[1])
    } else if (Array.isArray(node.children)) (node.children as { type: string }[]).forEach(customId)
  }
  tree.children.forEach(customId)
  for (const node of tree.children) {
    if (section && node.type === "heading" && node.depth <= headingLevel) {
      throw new DocsError(
        "DOCS_FRAGMENT_HEADING",
        "Fragment heading conflicts with the document structure.",
        { source, section, line: node.position?.start.line },
      )
    }
    visit(node)
  }
  for (const reference of references) {
    const url = definitions.get(reference.id)
    if (url) recordLink(url, reference.image, reference.line)
  }
  const portableText = changed ? parser.stringify(tree) : text
  const markdown = portableText.trim()
  const start = portableText.length - portableText.trimStart().length
  function visibleBlocks(roots: ProjectionNode[]): ProjectionNode[] {
    return roots.flatMap((node) => [
      ...(isBlock(node as Node) || node.type === "listItem" || node.type === "tableRow"
        ? [node]
        : []),
      ...(Array.isArray(node.children) ? visibleBlocks(node.children) : []),
    ])
  }
  const positions =
    !semantic.length || !changed
      ? undefined
      : (() => {
          const before = visibleBlocks(tree.children)
          const after = visibleBlocks(parser.parse(markdown).children)
          if (
            before.length !== after.length ||
            before.some((node, index) => node.type !== after[index]!.type)
          )
            throw new DocsError(
              "DOCS_OUTLINE_INVALID",
              "The Markdown projection changes the contributed block boundaries.",
              { source, section },
            )
          return new Map(before.map((node, index) => [node, after[index]!.position]))
        })()
  const semanticRanges = semantic.map(({ node }) => {
    const position = positions?.get(node) ?? node.position
    if (
      position?.start.offset === undefined ||
      position.end.offset === undefined ||
      (positions && !positions.has(node))
    )
      throw new DocsError(
        "DOCS_OUTLINE_INVALID",
        "Could not locate the outline block in its Markdown projection.",
        { source, section },
      )
    const prefix = positions ? 0 : start
    return [position.start.offset - prefix, position.end.offset - prefix] as const
  })
  // Distinct numeric IDs cannot collide with a repeated reference's generated suffix.
  let index = 0
  for (const nodes of footnotes.values()) {
    const identifier = (footnoteScope ? footnoteScope + "--" : "") + ++index
    for (const node of nodes) node.identifier = identifier
  }
  return {
    markdown,
    search: () => visibleMarkdownText(tree, false),
    web() {
      const hast = html.runSync(tree)
      const { semanticEntries, ...anchors } = anchorElements(
        hast as HastNode,
        custom,
        footnoteScope,
        semantic.map((item) => item.outline),
        source,
      )
      if (anchors.headings && !changed && !text.includes("\r")) {
        const first = text.indexOf(markdown)
        // Trimming indentation can change CommonMark block structure. Only reuse exact lines.
        const prefix = text.slice(0, first)
        if (/^\n*$/.test(prefix) && /^\n*$/.test(text.slice(first + markdown.length)))
          projectedHeadings.set(anchors.headings, {
            text: markdown + "\n",
            positions: treeHeadingPositions(tree, prefix.length),
            words: {
              include: visibleMarkdownText(tree, true),
              exclude: visibleMarkdownText(tree, false),
            },
          })
      }
      const decorated = outline.size
        ? anchors.headings?.flatMap((heading, i) => {
            const item = outline.get(anchors.headingIndexes?.indexes[i] ?? i)
            if (!item) return []
            const { anchor: _anchor, level: _level, ...entry } = item
            return [{ ...entry, anchor: heading.id }]
          })
        : undefined
      if (outline.size && decorated?.length !== outline.size)
        throw new DocsError(
          "DOCS_OUTLINE_INVALID",
          "A projected outline heading has no visible anchor.",
          { source, section },
        )
      const contributions = [...(decorated ?? []), ...semanticEntries.map((item) => item.entry)]
      const outlineRanges = semanticEntries.map(
        ({ index, entry }) => [entry.anchor, semanticRanges[index]!] as const,
      )
      return {
        ...(origins
          ? planWebContent(
              hast as HastNode,
              (node) => String(html.stringify(node as typeof hast)),
              origins,
            )
          : { html: String(html.stringify(hast)), renderPlan: undefined }),
        ...anchors,
        ...(contributions.length && { outline: contributions }),
        ...(outlineRanges.length && { outlineRanges }),
      }
    },
    losses,
    ...(links.length ? { links } : {}),
  }
}

function completeProjection({
  web,
  search: _search,
  ...portable
}: ReturnType<typeof prepareProjection>) {
  return { ...portable, ...web() }
}

function compileTree(...args: Parameters<typeof prepareProjection>) {
  return completeProjection(prepareProjection(...args))
}

/** Markdown is authoritative. Offsets refer to UTF-16 positions in this exact source string. */
export function parseContentMarkdown(source: string) {
  rejectUnscopedAccess(source, "content.md")
  const tree = parser.parse(source)
  const ranges = tree.children.map(nodeRange)
  const blocks = tree.children.map((node, i) =>
    portableBlock(node, () => source.slice(ranges[i]!.start, ranges[i]!.end)),
  )
  return { source, ranges, content: { schemaVersion: 1 as const, blocks } }
}

function nodeRange(node: MarkdownBlockNode) {
  return { start: node.position!.start.offset!, end: node.position!.end.offset! }
}

type MarkdownBlockNode = Node | Extract<Node, { type: "list" }>["children"][number]

function nestedBlocks(node: MarkdownBlockNode): readonly MarkdownBlockNode[] {
  return node.type === "list" || node.type === "listItem" || node.type === "blockquote"
    ? node.children
    : []
}

/** Child indices start at the document root. A list item occupies one level between its list and its blocks. */
export function inspectMarkdownBlocks(source: string) {
  const result: { path: number[]; type: Node["type"]; start: number; end: number }[] = []
  function visit(nodes: readonly MarkdownBlockNode[], prefix: number[]) {
    nodes.forEach((node, index) => {
      const path = [...prefix, index]
      if (node.type !== "listItem") result.push({ path, type: node.type, ...nodeRange(node) })
      const children = nestedBlocks(node)
      if (children.length) visit(children, path)
    })
  }
  visit(parser.parse(source).children, [])
  return result
}

export interface MarkdownBlockEdit {
  type: "markdown.block"
  start: number
  expected: string
  replacement: string
  /** From inspectMarkdownBlocks. Omit to address a top-level block by its start offset. */
  path?: readonly number[]
}

export function editMarkdownBlock(source: string, edit: MarkdownBlockEdit) {
  return reviewMarkdownBlock(source, edit).candidate
}

function selectedBlockRange(children: readonly MarkdownBlockNode[], path: readonly number[]) {
  const invalid = (message: string): never => {
    throw new DocsError("DOCS_EDIT_INVALID", message)
  }
  if (!path.length || !path.every((index) => Number.isSafeInteger(index) && index >= 0))
    return invalid("Invalid Markdown block path.")
  let nodes: readonly MarkdownBlockNode[] = children
  let selected: MarkdownBlockNode | undefined
  for (const index of path) {
    selected = nodes[index]
    if (!selected) return invalid("The selected Markdown block is missing.")
    nodes = nestedBlocks(selected)
  }
  if (!selected || selected.type === "listItem")
    return invalid("Select a Markdown block within the item.")
  return nodeRange(selected)
}

/** Locate the authored Markdown block at a path from inspectMarkdownBlocks. */
export function locateMarkdownBlock(source: string, path: readonly number[]) {
  return selectedBlockRange(parser.parse(source).children, path)
}

/** Review a positional replacement against one pinned source, returning the exact original slice and candidate. */
export function reviewMarkdownBlock(
  source: string,
  edit: MarkdownBlockEdit | { path: readonly number[]; replacement: string },
) {
  const before = parser.parse(source)
  const path =
    "start" in edit
      ? (edit.path ?? [before.children.findIndex((node) => nodeRange(node).start === edit.start)])
      : edit.path
  const invalid = (message: string): never => {
    throw new DocsError("DOCS_EDIT_INVALID", message)
  }
  const { start, end } = selectedBlockRange(before.children, path)
  const expected = source.slice(start, end)
  if ("expected" in edit && (start !== edit.start || expected !== edit.expected))
    return invalid("The selected Markdown block differs from the reviewed source.")
  const next = source.slice(0, start) + edit.replacement + source.slice(end)
  const delta = edit.replacement.length - expected.length
  let original: readonly MarkdownBlockNode[] = before.children
  let candidate: readonly MarkdownBlockNode[] = parser.parse(next).children
  for (const [depth, index] of path.entries()) {
    if (
      original.length !== candidate.length ||
      original.some((node, i) => {
        const after = candidate[i]!
        const a = nodeRange(node),
          b = nodeRange(after)
        return (
          b.start !== a.start + (i > index ? delta : 0) ||
          b.end !== a.end + (i >= index ? delta : 0) ||
          ((i !== index || depth + 1 < path.length) && node.type !== after.type)
        )
      })
    )
      return invalid(
        "The replacement must occupy one block and preserve adjacent block boundaries.",
      )
    original = nestedBlocks(original[index]!)
    candidate = nestedBlocks(candidate[index]!)
  }
  return { before: expected, candidate: next }
}

interface MdxSourceOptions {
  file?: string
  page?: boolean
}

function maskMdxFrontmatter(source: string, file: string) {
  const offset = pageBodyOffset(source, file)
  // Keep original lines and UTF-16 offsets for diagnostics, losses and source slices.
  return offset ? source.slice(0, offset).replace(/[^\r\n]/g, " ") + source.slice(offset) : source
}

/** Read semantic MDX as portable content. Set page for authored files with optional YAML frontmatter. */
export function parseContentMdx(
  source: string,
  options: MdxSourceOptions & {
    aliases?: ReadonlyMap<string, (typeof semanticComponents)[number]>
  } = {},
) {
  const file = options.file ?? "content.mdx"
  rejectUnscopedAccess(source, file)
  const tree = parseMdx(options.page ? maskMdxFrontmatter(source, file) : source)
  const ranges = tree.children.map(nodeRange)
  const losses: ProjectionLoss[] = []
  const names = new WeakMap<object, string>()
  function applyAliases(node: Jsx) {
    if (node.name && (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement")) {
      names.set(node, node.name)
      node.name = options.aliases?.get(node.name) ?? node.name
    }
    if (Array.isArray(node.children)) (node.children as Jsx[]).forEach(applyAliases)
  }
  const blocks = tree.children.map((node, i) => {
    const element = node as unknown as Jsx
    if (options.aliases?.size) applyAliases(element)
    const media = semanticMedia(element)
    if (media) return media
    const start = losses.length
    const projected = projectMdx(node, file, undefined, (child, name) => {
      if (name === "Audio" || name === "Video")
        losses.push({
          target: "web",
          kind: "media-player",
          severity: "warning",
          source: file,
          line: child.position?.start.line,
          message: "A nested media player becomes file links in portable content.",
        })
      else losses.push(componentLoss(child, names.get(child) ?? name, file))
    })
    const block = portableBlock(projected, () =>
      projected === node
        ? source.slice(ranges[i]!.start, ranges[i]!.end)
        : parser.stringify({ type: "root", children: [projected] }).trimEnd(),
    )
    return losses.length === start ? block : { ...block, losses: losses.slice(start) }
  })
  return { source, ranges, losses, content: { schemaVersion: 1 as const, blocks } }
}

function rejectUnscopedAccess(text: string, source: string) {
  if (markdownAccessSegments(text, source))
    throw new DocsError(
      "DOCS_ACCESS_UNSUPPORTED",
      "Compile restricted Markdown as a document or fragment with access rules.",
      { source },
    )
}

function rejectUnscopedBlockAccess(block: LiteralBlock, source: string) {
  if ("access" in block && block.access !== undefined)
    throw new DocsError(
      "DOCS_ACCESS_UNSUPPORTED",
      "Compile restricted blocks as part of an access-aware document.",
      { source },
    )
}

function portableBlock(node: Node, fallback: () => string): LiteralBlock {
  return structuredBlock(node) ?? { type: "markdown", value: fallback() }
}

function structuredBlock(
  node: Node,
): Exclude<LiteralBlock, { type: "markdown" | "media" }> | undefined {
  if (node.type === "html" && isBreakTag(node.value))
    return { type: "paragraph", children: [{ type: "hardBreak" }] }
  if (node.type === "blockquote") {
    const blocks = node.children.map(structuredBlock)
    if (blocks.every((block) => block !== undefined)) return { type: "blockquote", blocks }
    return
  }
  if (node.type === "paragraph" || node.type === "heading") {
    const children = portableInlines(node.children)
    if (children)
      return node.type === "heading"
        ? { type: "heading", depth: node.depth, children }
        : { type: "paragraph", children }
  }
  if (
    node.type === "code" &&
    (!node.lang || /^\S+$/u.test(node.lang)) &&
    (!node.meta || !/[\r\n]/.test(node.meta))
  )
    return {
      type: "codeBlock",
      value: node.value,
      ...(node.lang && { language: node.lang }),
      ...(node.meta && { meta: node.meta }),
    }
  if (node.type === "list") {
    const list = portableList(node)
    if (list) return list
  }
  if (node.type === "table" && node.align?.length) {
    const rows: Inline[][][] = []
    for (const row of node.children) {
      const cells = row.children.map((cell) => portableInlines(cell.children))
      if (cells.length !== node.align.length || !cells.every((cell) => cell !== undefined)) break
      rows.push(cells)
    }
    if (rows.length === node.children.length) return { type: "table", align: node.align, rows }
  }
}

type MarkdownInline = Extract<Node, { type: "paragraph" }>["children"][number]
function portableInlines(nodes: MarkdownInline[]): Inline[] | undefined {
  const result: Inline[] = []
  for (const node of nodes) {
    if (node.type === "break" || (node.type === "html" && isBreakTag(node.value)))
      result.push({ type: "hardBreak" })
    else if (node.type === "text" || node.type === "inlineCode")
      result.push({ type: node.type === "text" ? "text" : "code", value: node.value })
    else if (node.type === "image")
      result.push({
        type: "image",
        url: node.url,
        alt: node.alt ?? "",
        ...(node.title != null && { title: node.title }),
      })
    else if (
      node.type === "strong" ||
      node.type === "emphasis" ||
      node.type === "delete" ||
      node.type === "link"
    ) {
      const children = portableInlines(node.children)
      if (!children) return
      result.push(
        node.type === "link"
          ? {
              type: "link",
              url: node.url,
              ...(node.title != null && { title: node.title }),
              children,
            }
          : { type: node.type === "delete" ? "strikethrough" : node.type, children },
      )
    } else return
  }
  return result
}

function portableList(node: Extract<Node, { type: "list" }>): ListBlock | undefined {
  const items: ListBlock["items"] = []
  for (const item of node.children) {
    const blocks = item.children.map(structuredBlock)
    if (!blocks.every((block) => block !== undefined)) return
    items.push({
      blocks,
      ...(item.checked != null && { checked: item.checked }),
      ...(item.spread && { spread: true }),
    })
  }
  return {
    type: "list",
    ordered: !!node.ordered,
    ...(node.start != null && node.start !== 1 && { start: node.start }),
    ...(node.spread && { spread: true }),
    items,
  }
}

function contentNodes(
  annotations: ReadonlyMap<string, AnnotationProjection> | undefined,
  source: string,
  losses: ProjectionLoss[],
  origin?: BlockOrigin,
) {
  let renderMarks = 0
  function inlines(nodes: Inline[], insideLink = false): MarkdownInline[] {
    return nodes.flatMap((node): MarkdownInline[] => {
      if (node.type === "hardBreak") return [{ type: "html", value: "<br>" }]
      if ("value" in node)
        return [{ type: node.type === "text" ? "text" : "inlineCode", value: node.value }]
      if (node.type === "image") return [{ ...node }]
      const wrapper =
        node.type === "annotation"
          ? projectAnnotation(node, annotations?.get(node.name), source, losses, origin)
          : node
      if (!wrapper) return inlines(node.children, insideLink)
      checkInlineLink(wrapper.type, insideLink, source)
      const children = inlines(node.children, insideLink || wrapper.type === "link")
      const hint = (wrapper as RenderedMark)[annotationRenderer]
      const mark: MarkdownInline =
        wrapper.type === "link"
          ? { ...wrapper, children }
          : { type: wrapper.type === "strikethrough" ? "delete" : wrapper.type, children }
      if (!hint) return [mark]
      renderMarks++
      return [
        {
          type: "docsComponent",
          name: hint.type,
          contentType: hint.type,
          props: JSON.stringify(hint.props),
          island: false,
          inline: true,
          content: [],
          children: [mark],
        } as unknown as MarkdownInline,
      ]
    })
  }
  const toList = (list: ListBlock): Extract<Node, { type: "list" }> => ({
    type: "list",
    ordered: list.ordered,
    start: list.start ?? (list.ordered ? 1 : null),
    spread: list.spread ?? false,
    children: list.items.map((item) => ({
      type: "listItem",
      checked: item.checked ?? null,
      spread: item.spread ?? false,
      children: item.blocks.map(toNode),
    })),
  })
  type Structured = Exclude<LiteralBlock, { type: "markdown" | "media" }>
  type StructuredNode = Extract<
    Node,
    { type: "blockquote" | "list" | "code" | "table" | "heading" | "paragraph" }
  >
  let outlineMarks = 0
  function toNode(block: Structured): StructuredNode {
    const node = structuredNode(block)
    if (block.outline) {
      outlineMarks++
      Object.assign((node.data ??= {}), { docsOutline: block.outline })
    }
    return node
  }
  function structuredNode(block: Structured): StructuredNode {
    rejectUnscopedBlockAccess(block, source)
    if (block.type === "blockquote")
      return { type: "blockquote", children: block.blocks.map(toNode) }
    if (block.type === "codeBlock")
      return {
        type: "code",
        value: block.value,
        lang: block.language ?? null,
        meta: block.meta ?? null,
      }
    if (block.type === "list") return toList(block)
    if (block.type === "table")
      return {
        type: "table",
        align: block.align,
        children: block.rows.map((row, index) => {
          const outline = block.rowOutlines?.[index]
          if (outline) outlineMarks++
          const result: Extract<StructuredNode, { type: "table" }>["children"][number] = {
            type: "tableRow",
            children: row.map((cell) => ({ type: "tableCell", children: inlines(cell) })),
          }
          if (outline) Object.assign((result.data ??= {}), { docsOutline: outline })
          return result
        }),
      }
    return { ...block, children: inlines(block.children) }
  }
  return { toNode, renderMarkCount: () => renderMarks, outlineMarkCount: () => outlineMarks }
}

function contentBlockTree(
  blocks: readonly LiteralBlock[],
  annotations: ReadonlyMap<string, AnnotationProjection> | undefined,
  source: string,
  losses: ProjectionLoss[],
  origin?: BlockOrigin,
  options?: {
    section?: string
    headingLevel?: number
    footnoteScope?: string
    renderPlan?: boolean
    templateTable?: boolean
    renderGroups?: readonly import("@docs-sdk-dev/reader/composition").ContentRenderGroup[]
  },
) {
  const { toNode, renderMarkCount, outlineMarkCount } = contentNodes(
    annotations,
    source,
    losses,
    origin,
  )
  // A single native table already has a complete syntax tree. No cross-block Markdown can affect it.
  const only = blocks.length === 1 && blocks[0]
  if (
    only &&
    only.type === "table" &&
    !only.outline &&
    !only.rowOutlines &&
    !options?.renderGroups?.length
  ) {
    const tree = { type: "root" as const, children: [toNode(only)] }
    const table = (options?.templateTable ? templateTablePrinter : blockPrinter)
      .stringify(tree)
      .trimEnd()
    return { markdown: table, tree: tree as ReturnType<typeof parser.parse> }
  }
  const markedParts = new Map<number, ReturnType<typeof toNode>>()
  const mediaParts = new Map<number, MediaBlock>()
  const mediaOutlines = new Map<number, ProjectedOutline>()
  const outlineParts = new Map<number, ReturnType<typeof toNode>>()
  type OutlineNode = {
    type: string
    data?: object
    position?: Node["position"]
    children?: readonly OutlineNode[]
  }
  function copyOutlinePositions(
    authored: OutlineNode,
    parsed: OutlineNode | undefined,
    replace: boolean,
  ) {
    const outline = (authored.data as { docsOutline?: ProjectedOutline } | undefined)?.docsOutline
    if (outline) {
      if (!parsed || authored.type !== parsed.type || !parsed.position)
        throw new DocsError(
          "DOCS_OUTLINE_INVALID",
          "Surrounding Markdown hides the contributed block.",
          { source },
        )
      if (replace) authored.position = parsed.position
      else Object.assign((parsed.data ??= {}), { docsOutline: outline })
    }
    authored.children?.forEach((child, index) =>
      copyOutlinePositions(child, parsed?.children?.[index], replace),
    )
  }
  const groups = options?.renderGroups ?? []
  const boundaries = new Map<number, number>()
  for (const group of groups) {
    boundaries.set(group.start, 0)
    boundaries.set(group.end, 0)
  }
  const parts: string[] = []
  let children: ReturnType<typeof toNode>[] = []
  function flush() {
    if (!children.length) return
    parts.push(blockPrinter.stringify({ type: "root", children }).trimEnd())
    children = []
  }
  for (const [index, block] of blocks.entries()) {
    rejectUnscopedBlockAccess(block, source)
    if (boundaries.has(index)) {
      flush()
      boundaries.set(index, parts.length)
    }
    const before = renderMarkCount()
    const beforeOutline = outlineMarkCount()
    if (block.type === "markdown") {
      if (block.outline)
        throw new DocsError(
          "DOCS_OUTLINE_INVALID",
          "Use a structured block to contribute a precise outline anchor.",
          { source },
        )
      rejectUnscopedAccess(block.value, source)
      flush()
      parts.push(block.value)
    } else if (block.type === "media") {
      if (!isMediaBlock(block))
        throw new DocsError("DOCS_CONTENT_INVALID", "Invalid media block.", { source })
      flush()
      mediaParts.set(parts.length, block)
      if (block.outline) mediaOutlines.set(parts.length, block.outline)
      parts.push(
        blockPrinter.stringify({ type: "root", children: [mediaParagraph(block)] }).trimEnd(),
      )
      losses.push(mediaLoss(block.kind, source))
    } else {
      const node = toNode(block)
      const rendered = renderMarkCount() > before
      const outlined = outlineMarkCount() > beforeOutline
      if (rendered || outlined) {
        flush()
        if (rendered) markedParts.set(parts.length, node)
        if (outlined) outlineParts.set(parts.length, node)
        const printer =
          node.type === "table" && options?.templateTable ? templateTablePrinter : blockPrinter
        parts.push(printer.stringify({ type: "root", children: [node] }).trimEnd())
      } else children.push(node)
    }
  }
  flush()
  boundaries.set(blocks.length, parts.length)
  const markdown = parts.join("\n\n")
  const tree = parser.parse(markdown)
  if (mediaParts.size || outlineParts.size || markedParts.size) {
    const roots = new Map(tree.children.map((node) => [node.position?.start.offset, node]))
    let offset = 0
    for (const [index, part] of parts.entries()) {
      const marked = markedParts.get(index)
      const outlined = outlineParts.get(index)
      if (outlined) {
        const parsed = roots.get(offset)
        if (parsed?.type !== outlined.type || parsed.position?.end.offset !== offset + part.length)
          throw new DocsError(
            "DOCS_OUTLINE_INVALID",
            "Surrounding Markdown hides the contributed block.",
            { source },
          )
        copyOutlinePositions(outlined, parsed, !!marked)
      }
      if (marked) {
        const node = roots.get(offset)
        if (node?.type !== marked.type || node.position?.end.offset !== offset + part.length)
          throw new DocsError(
            "DOCS_COMPONENT_PROJECTION",
            "Surrounding Markdown obscures an inline renderer.",
            { source },
          )
        Object.assign(node, marked)
      }
      const media = mediaParts.get(index)
      if (media) {
        const node = roots.get(offset)
        if (
          node?.type !== "paragraph" ||
          node.position?.end.offset !== offset + part.length ||
          node.children[0]?.type !== "link"
        )
          throw new DocsError(
            "DOCS_CONTENT_INVALID",
            "Surrounding Markdown prevents rendering the media block.",
            { source },
          )
        const player = node as MediaParagraph
        const outline = mediaOutlines.get(index)
        player.data = {
          docsMedia: media.kind,
          ...(outline && { docsOutline: outline }),
        } as typeof player.data
      }
      offset += part.length + 2
    }
  }
  if (groups.length) {
    let offset = 0
    const starts = parts.map((part) => {
      const start = offset
      offset += part.length + 2
      return start
    })
    starts.push(offset)
    const ranges = groups.map((group) => ({
      group,
      start: starts[boundaries.get(group.start)!]!,
      end: starts[boundaries.get(group.end)!]! - 2,
    }))
    const roots: Node[] = []
    const stack: { end: number; node: ComponentNode }[] = []
    let next = 0
    const invalid = () =>
      new DocsError(
        "DOCS_COMPONENT_PROJECTION",
        "Surrounding Markdown obscures the registered content fallback.",
        { source },
      )
    for (const node of tree.children) {
      const { start, end } = node.position!
      while (stack.length && stack.at(-1)!.end <= start.offset!) stack.pop()
      let target = stack.at(-1)?.node.children ?? roots
      while (next < ranges.length && ranges[next]!.start <= start.offset!) {
        const entry = ranges[next++]!
        if (entry.end < end.offset! || (stack.length && entry.end > stack.at(-1)!.end))
          throw invalid()
        const wrapper: ComponentNode = {
          type: "docsComponent",
          name: entry.group.type,
          contentType: entry.group.type,
          props: JSON.stringify(entry.group.props),
          inline: false,
          island: false,
          children: [],
          content: [],
          position: { start, end },
        }
        target.push(wrapper as unknown as Node)
        target = wrapper.children
        stack.push({ end: entry.end, node: wrapper })
      }
      if (
        (stack.length && end.offset! > stack.at(-1)!.end) ||
        (next < ranges.length && ranges[next]!.start < end.offset!)
      )
        throw invalid()
      target.push(node)
      for (const entry of stack) entry.node.position!.end = end
    }
    if (next < ranges.length) throw invalid()
    tree.children = roots
  }
  return { markdown, tree }
}

export function prepareContentBlocks(
  blocks: readonly LiteralBlock[],
  annotations: ReadonlyMap<string, AnnotationProjection> | undefined,
  source: string,
  losses: ProjectionLoss[],
  origin?: BlockOrigin,
  resolveLink?: ResolveLink,
  options?: Parameters<typeof contentBlockTree>[5],
) {
  const { markdown, tree } = contentBlockTree(blocks, annotations, source, losses, origin, options)
  return prepareProjection(markdown, source, tree, {
    resolveLink,
    ...options,
    origins: options?.renderPlan ? new Map() : undefined,
  })
}

export function projectContentBlocks(...args: Parameters<typeof prepareContentBlocks>) {
  return completeProjection(prepareContentBlocks(...args))
}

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
