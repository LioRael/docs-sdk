import { type ComponentRegistry } from "./components.js"
import { parseMdx, maskMdxFrontmatter } from "./markdown-mdx.js"
import { rejectUnscopedAccess, portableBlock, contentBlockTree } from "./markdown-content.js"
import {
  parser,
  type ComponentNode,
  type Node,
  isBreakTag,
  html,
  anchorElements,
  type HastNode,
} from "./markdown-renderer.js"
import { type ProjectionLoss, type Artifact, DocsError } from "./model.js"
import { projectMdx, componentLoss } from "./markdown-mdx-projection.js"
import {
  attributes,
  type Jsx,
  isBlock,
  semanticComponents,
  semanticMedia,
} from "./markdown-components.js"
import { type MediaParagraph, prepareMediaHtml } from "./markdown-media.js"
import type { ProjectedOutline } from "@docs-sdk-dev/reader"
import {
  plainParagraphs,
  visibleMarkdownText,
  projectedHeadings,
  treeHeadingPositions,
} from "./markdown-parser.js"
import { planWebContent } from "./render-plan.js"
import { nodeRange } from "./markdown-block-edits.js"
import {
  editorialFence,
  editorialImage,
  editorialTable,
  editorialProse,
  literalListLabels,
} from "./markdown-editorial.js"
import { type MdxSourceOptions } from "./markdown-mdx.js"
import type { LiteralBlock, AnnotationProjection, BlockOrigin } from "./content.js"
export { inspectMdx, markdownFileReferences, type MdxConstruct } from "./markdown-inspection.js"
export { type MdxSourceOptions } from "./markdown-mdx.js"
export { type MarkdownInline } from "./markdown-content.js"

export { markdownAsMdx, headingSlug } from "./markdown-renderer.js"
export { codeTitle, semanticComponents } from "./markdown-components.js"
export {
  markdownDependencies,
  bindingMarkup,
  type PackageInclude,
  type IncludedMarkdown,
  type ResolvePackageInclude,
  type ResolveDocumentInclude,
  type ResolveMdxFact,
  prepareIncludes,
} from "./markdown-includes.js"
export { markdownLinks } from "./markdown-links.js"
export {
  type MdxAttributeEdit,
  editableMdxElements,
  markdownValueSpans,
  editMdxAttribute,
  projectBlockValues,
} from "./markdown-mdx-edits.js"

export {
  editMarkdownBlock,
  inspectMarkdownBlocks,
  locateMarkdownBlock,
  reviewMarkdownBlock,
  type MarkdownBlockEdit,
} from "./markdown-block-edits.js"

export { contextualMarkdown, materializeFumadocsConditions } from "./markdown-context.js"

export type ResolveLink = (source: string, url: string) => string
/** A site link or asset URL after resolving relative document links. */
export interface SiteLink {
  url: string
  line?: number
  image?: true
  media?: true
}

type PlainMarkdownParser = (text: string) => ReturnType<typeof parser.parse> | undefined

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
  captureTree?: (tree: ReturnType<typeof parseMdx>) => void,
  parsePlainMarkdown?: PlainMarkdownParser,
  editorRevision?: string,
) {
  rejectUnscopedAccess(text, source)
  const isMdx = source.endsWith(".mdx")
  const tree =
    preparedTree ?? (isMdx ? parseMdx(text) : (parsePlainMarkdown?.(text) ?? parser.parse(text)))
  const editorialOrigins = editorRevision
    ? new Map(
        tree.children.flatMap((node) => {
          if (!isMdx && node.type === "list")
            return literalListLabels(text, node).map(
              ({ start }) =>
                [start.offset!, { tag: "li", stamp: editorRevision + ":" + start.line }] as const,
            )
          if (!isMdx && (node.type === "table" || node.type === "paragraph")) {
            const media =
              node.type === "table" ? editorialTable(text, node) : editorialImage(text, node)
            if (media)
              return [
                [
                  media.start,
                  {
                    tag: node.type === "table" ? "table" : "p",
                    stamp: editorRevision + ":" + media.line,
                  },
                ] as const,
              ]
          }
          if (node.type === "code") {
            const fence = editorialFence(text, node)
            return fence
              ? [[fence.start, { tag: "pre", stamp: editorRevision + ":" + fence.line }] as const]
              : []
          }
          if (node.type !== "paragraph" && node.type !== "heading" && node.type !== "blockquote")
            return []
          const mapped = editorialProse(text, node, isMdx)
          if (!mapped) return []
          const tag =
            node.type === "blockquote"
              ? "blockquote"
              : node.type === "paragraph"
                ? "p"
                : `h${node.depth}`
          return [[mapped.blockStart, { tag, stamp: editorRevision + ":" + mapped.line }] as const]
        }),
      )
    : undefined
  const losses: ProjectionLoss[] = []
  const origins = renderPlan
    ? new Map<number, import("./render-plan.js").SemanticRenderOrigin>()
    : undefined
  if (isMdx || preparedTree) {
    tree.children = tree.children.map((node) =>
      projectMdx(
        node,
        source,
        section,
        (child, name) => {
          if (origins && child.position?.start.offset !== undefined) {
            // Preserve display metadata for built-ins. URL-bearing nodes take their resolved values from sanitized HAST.
            const literal = attributes(child)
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
  const shorthand = !isMdx && /\[![A-Z]+\]/.test(text)
  if (shorthand) tree.children = tree.children.map((node) => projectMdx(node, source, section))
  captureTree?.(tree)
  const compiled = compileTree(text, source, tree, {
    section,
    headingLevel,
    resolveLink,
    footnoteScope,
    losses,
    reprint: isMdx || shorthand || preparedTree !== undefined,
    origins,
    editorialOrigins,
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
  const projection = {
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
  const paragraph = tree.children[0]
  if (
    !isMdx &&
    !parsePlainMarkdown &&
    !preparedTree &&
    !shorthand &&
    tree.children.length === 1 &&
    paragraph?.type === "paragraph" &&
    paragraph.children.length === 1 &&
    paragraph.children[0]?.type === "text" &&
    paragraph.children[0].value === projection.markdown
  )
    plainParagraphs.set(projection, projection.markdown)
  return projection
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
    editorialOrigins,
  }: {
    section?: string
    headingLevel?: number
    resolveLink?: ResolveLink
    footnoteScope?: string
    losses?: ProjectionLoss[]
    reprint?: boolean
    origins?: ReadonlyMap<number, import("./render-plan.js").SemanticRenderOrigin>
    editorialOrigins?: ReadonlyMap<number, { tag: string; stamp: string }>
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
  const hiddenHeadings = new Set<number>()
  const outline = new Map<number, ProjectedOutline>()
  type ProjectionNode = {
    type: string
    children?: unknown
    position?: Node["position"]
    inline?: boolean
    hidden?: boolean
    data?: {
      hProperties?: Record<string, unknown>
      docsOutline?: ProjectedOutline
    }
  }
  const semantic: { outline: ProjectedOutline; node: ProjectionNode }[] = []
  const customId = (node: ProjectionNode, hidden = false) => {
    hidden ||= node.type === "docsWhen" && !!node.hidden
    const item = hidden ? undefined : node.data?.docsOutline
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
      if (hidden) hiddenHeadings.add(custom.length)
      custom.push(match?.[1])
    } else if (Array.isArray(node.children))
      (node.children as ProjectionNode[]).forEach((child) => customId(child, hidden))
  }
  tree.children.forEach((node) => customId(node))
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
    return roots.flatMap((node) =>
      node.type === "docsWhen" && node.hidden
        ? []
        : [
            ...(isBlock(node as Node) || node.type === "listItem" || node.type === "tableRow"
              ? [node]
              : []),
            ...(Array.isArray(node.children) ? visibleBlocks(node.children) : []),
          ],
    )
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
      // Stamp only HTML elements produced from a literal authored node.
      // Apply after sanitization, so source HTML cannot supply an editor stamp itself.
      if (editorialOrigins?.size) {
        function stamp(node: HastNode) {
          const offset = node.position?.start.offset
          const origin = offset === undefined ? undefined : editorialOrigins!.get(offset)
          if (origin && node.type === "element" && node.tagName === origin.tag)
            node.properties = { ...node.properties, dataDocsEditorSource: origin.stamp }
          if (
            node.type === "element" &&
            (node.tagName === "ul" ||
              node.tagName === "ol" ||
              node.tagName === "li" ||
              node.tagName === "figure")
          )
            for (const child of node.children ?? []) stamp(child)
        }
        for (const node of (hast as HastNode).children ?? []) stamp(node)
      }
      const { semanticEntries, headingSourceIndexes, ...anchors } = anchorElements(
        hast as HastNode,
        custom,
        footnoteScope,
        semantic.map((item) => item.outline),
        source,
        hiddenHeadings,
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
            const item = outline.get(headingSourceIndexes[i] ?? i)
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
    if (Array.isArray(node.children)) node.children.forEach(applyAliases)
  }
  const blocks = tree.children.map((node, i) => {
    const element: Jsx = node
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
