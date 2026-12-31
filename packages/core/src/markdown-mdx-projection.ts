import { resolveExampleAsset } from "./example-convention.js"
import {
  type Node,
  type ComponentNode,
  type DocumentNode,
  documentNode,
  parser,
  type Block,
  componentTreeNode,
} from "./markdown-renderer.js"
import { type ProjectionLoss, DocsError } from "./model.js"
import { mediaLoss, mediaParagraph } from "./markdown-media.js"
import {
  type Jsx,
  literalCode,
  codeGroup,
  packageInstall,
  semanticMedia,
  typeTableRows,
  typeTable,
  supportedFiles,
  treeList,
  treeEntries,
  supportedList,
  attributes,
  blank,
  itemsOf,
  tabPanels,
  supported,
  calloutLabel,
  calloutTypes,
  isBlock,
  stepsOf,
} from "./markdown-components.js"
import { type ComponentRegistry, componentProps } from "./components.js"
import { projectExample, contentScope } from "./source-reference.js"
import { blockLosses } from "@docs-sdk-dev/reader/composition"
import {
  contentBlockTree,
  portableBlock,
  contentNodes,
  rejectUnscopedBlockAccess,
  rejectUnscopedAccess,
} from "./markdown-content.js"
import type { ProjectedOutline } from "@docs-sdk-dev/reader"
import type { LiteralBlock } from "./content.js"
import { isContentTree } from "./content-schema.js"

export function componentLoss(
  node: Pick<Node, "position">,
  name: string,
  source: string,
): ProjectionLoss {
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
type ProjectedElement = (node: Pick<Jsx, "position" | "attributes">, name: string) => void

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
    let asset = resolveExampleAsset(definition.exampleAssets, String(props.ref), location)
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
    const exampleAnchor = props.outline === undefined ? props.anchor : undefined
    if (
      exampleAnchor !== undefined &&
      (typeof exampleAnchor !== "string" || !/^[\p{L}\p{N}_-]+$/u.test(exampleAnchor))
    )
      throw new DocsError("DOCS_OUTLINE_INVALID", "Invalid example anchor.", location)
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
      ...(typeof exampleAnchor === "string" && { exampleAnchor }),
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
    const part = child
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
  const asMarkdown = () => parser.stringify({ type: "root", children }).trim()
  let projected: Node[]
  try {
    if (definition.decorative) projected = children
    else if (definition.projection?.semantic) {
      const originals = new Map<LiteralBlock, Node>()
      const toBlocks = (nodes: readonly Node[]) =>
        nodes.map((node) => {
          const block = portableBlock(node, () =>
            parser.stringify({ type: "root", children: [node] }).trim(),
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

const calloutShorthand = {
  NOTE: "note",
  TIP: "tip",
  IMPORTANT: "important",
  WARNING: "warning",
  CAUTION: "danger",
} as const

function shorthand(node: Extract<Node, { type: "blockquote" }>): Jsx | undefined {
  const [marker, ...body] = node.children
  if (marker?.type !== "paragraph") return
  const [first, ...inline] = marker.children
  if (first?.type !== "text") return
  const match = /^\[!([A-Z]+)\](?:\r?\n|$)/.exec(first.value)
  if (
    !match ||
    (!match[0].includes("\n") && inline[0]?.position?.start.line === first.position?.end.line)
  )
    return
  const name = match[1]!
  const rest = first.value.slice(match[0].length)
  const content =
    rest || inline.length
      ? [
          { ...marker, children: [...(rest ? [{ ...first, value: rest }] : []), ...inline] },
          ...body,
        ]
      : body
  const element = {
    type: "mdxJsxFlowElement" as const,
    position: node.position,
    attributes: [],
  }
  if (Object.hasOwn(calloutShorthand, name))
    return {
      ...element,
      name: "Callout",
      attributes: [
        {
          type: "mdxJsxAttribute",
          name: "type",
          value: calloutShorthand[name as keyof typeof calloutShorthand],
        },
      ],
      children: content,
    }
  if (name === "STEPS") {
    const [list] = content
    if (content.length !== 1 || list?.type !== "list" || !list.ordered) return
    return {
      ...element,
      name: "Steps",
      children: list.children.map((item) => ({
        ...element,
        name: "Step",
        position: item.position,
        children: item.children,
      })),
    }
  }
  if (name === "CODEGROUP") {
    const group = { ...element, name: "CodeGroup", children: content }
    if (codeGroup(group)) return group
  }
}

export function projectMdx(
  node: Node,
  source: string,
  section?: string,
  onElement?: ProjectedElement,
  components?: ComponentRegistry,
  synthetic = false,
): Node {
  const project = (child: Node) => projectMdx(child, source, section, onElement, components)
  if (["docsScope", "docsWhen"].includes(node.type)) {
    const scope = node as unknown as DocumentNode
    return documentNode({ ...scope, children: scope.children.map(project) })
  }
  // Project components used inside a line, at any depth of formatting, such as a badge in a heading.
  const projectInline = (nodes: readonly Node[]): Node[] =>
    nodes.map((child) => {
      const element = child
      if (
        components &&
        element.type === "mdxJsxTextElement" &&
        element.name &&
        components.has(element.name)
      ) {
        onElement?.(child, element.name)
        return componentTreeNode(
          projectComponent(element, true, components, source, section, project, projectInline),
        )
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
  if (node.type === "blockquote") {
    const element = shorthand(node)
    if (element) return projectMdx(element as Node, source, section, onElement, components, true)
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
  const original: Jsx = node
  if (!synthetic && original.type === "mdxJsxFlowElement" && original.name)
    onElement?.(node, original.name)
  if (
    !synthetic &&
    components &&
    original.type === "mdxJsxFlowElement" &&
    original.name &&
    components.has(original.name)
  )
    return componentTreeNode(
      projectComponent(original, false, components, source, section, project, projectInline),
    )
  if (original.name === "Playground" && components?.get("Example")?.exampleAssets)
    return componentTreeNode(
      projectComponent(
        { ...original, name: "Example" },
        false,
        components,
        source,
        section,
        project,
        projectInline,
        "playground",
      ),
    )
  const code = literalCode(original)
  if (code) return { ...code, position: node.position }
  const element = codeGroup(original) ?? packageInstall(original) ?? original
  const media = semanticMedia(element)
  if (media) return mediaParagraph(media, node.position)
  const rows = typeTableRows(element)
  if (rows) return { ...typeTable(rows), position: node.position } as Node
  if (supportedFiles(element)) {
    const tree = {
      ...treeList(treeEntries(element.children)!),
      data: { hProperties: { dataDocsFileList: "", role: "list" } },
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
    const items = (element.children ?? [])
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
          onElement?.(item, "Release")
          labelParts.push(
            { type: "text", value: " — " },
            {
              type: "emphasis",
              data: { hName: "time", hProperties: { dateTime: values.date } },
              children: [{ type: "text", value: values.date! }],
            },
          )
        } else if (values.description)
          labelParts.push({
            type: "text",
            value: " — " + values.description,
            data: {
              hName: "span",
              hProperties: { dataDocsCardDescription: "" },
              hChildren: [{ type: "text", value: " " + values.description }],
            },
          })
        const label: Extract<Node, { type: "paragraph" }> = {
          type: "paragraph",
          ...(disclosure && { data: { hName: "summary" } }),
          children: labelParts,
        }
        const content =
          item.type === "mdxJsxTextElement"
            ? ((item.children as Node[]) ?? []).length
              ? [
                  {
                    type: "paragraph",
                    children: item.children as Extract<Node, { type: "paragraph" }>["children"],
                  } as const,
                ]
              : []
            : (item.children as Node[]).map(project)
        return {
          type: "listItem" as const,
          spread: content.length > 0,
          children: [label, ...(content as Block[])],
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
    const projected: Extract<Node, { type: "list" }> = {
      type: "list",
      ...(data && { data }),
      ordered: false,
      spread: items.some((item) => item.spread),
      children: items,
      position: node.position,
    }
    assertProjectedTree(projected, source, section)
    return projected
  }
  const panels = tabPanels(element)
  if (panels) {
    // The static projection retains every panel. Site adapters can enhance this list in place.
    const preference = element.attributes?.find((attribute) => attribute.name === "context")?.value
    const items = panels.map(({ tab, title }) => {
      const label: Extract<Node, { type: "paragraph" }> = {
        type: "paragraph",
        children: [{ type: "strong", children: [{ type: "text", value: title }] }],
      }
      const content =
        tab.type === "mdxJsxTextElement"
          ? [
              {
                type: "paragraph",
                children: tab.children as Extract<Node, { type: "paragraph" }>["children"],
              } as const,
            ]
          : (tab.children as Node[]).map((child) => {
              const content = project(child)
              if (
                content.type !== "code" ||
                (original.name !== "CodeGroup" && original.name !== "PackageInstall")
              )
                return content
              return { ...content, data: { ...content.data, docsCodePanel: original.name } }
            })
      const value = typeof preference === "string" ? attributes(tab)?.value : undefined
      return {
        type: "listItem" as const,
        spread: true,
        children: [label, ...(content as Block[])],
        ...(value !== undefined && { data: { hProperties: { dataDocsTabValue: value } } }),
      }
    })
    const list: Extract<Node, { type: "list" }> = {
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
    }
    assertProjectedTree(list, source, section)
    return list
  }
  if (supported(element) && element.name === "Callout") {
    const values = attributes(element)!
    const children = (node as { children: Node[] }).children.map(project)
    const type = values.type as keyof typeof calloutTypes | undefined
    const label = values.title ?? (type && calloutLabel(type))
    const heading: Block[] = label
      ? [
          {
            type: "paragraph",
            data: { hProperties: { dataDocsCalloutTitle: "" } },
            children: [{ type: "strong", children: [{ type: "text", value: label }] }],
          },
        ]
      : []
    // Semantic flow nodes are already projected, but mdast's Block union only lists standard nodes.
    const isFlow = (child: Node): child is Block => {
      if (isBlock(child)) return true
      const custom = child as unknown as DocumentNode | ComponentNode
      return (
        custom.type === "docsScope" ||
        custom.type === "docsWhen" ||
        (custom.type === "docsComponent" && !custom.inline)
      )
    }
    if (children.every(isFlow))
      return {
        type: "blockquote",
        data: {
          hProperties: {
            dataDocsCallout: "",
            role: "note",
            ...(type && { dataDocsCalloutType: calloutTypes[type] }),
          },
        },
        children: [...heading, ...children],
        position: node.position,
      }
  }
  if (supported(element) && element.name === "Steps") {
    const items = (element.children ?? [])
      .filter((child) => !blank(child))
      .flatMap((child) => stepsOf(child)!)
      .map((step) => {
        const content =
          step.type === "mdxJsxTextElement"
            ? [
                {
                  type: "paragraph",
                  children: step.children as Extract<Node, { type: "paragraph" }>["children"],
                } as const,
              ]
            : (step.children as Node[]).map(project)
        return { type: "listItem" as const, spread: false, children: content as Block[] }
      })
    const list: Extract<Node, { type: "list" }> = {
      type: "list",
      data: { hProperties: { dataDocsSteps: "" } },
      ordered: true,
      start: 1,
      spread: false,
      children: items,
      position: node.position,
    }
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
