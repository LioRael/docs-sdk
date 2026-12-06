import { prepareContentBlocks, projectContentBlocks } from "./markdown.js"
import type { ProjectionLoss } from "./model.js"
import type { LiteralBlock } from "./content-schema.js"
import {
  blockLosses,
  type AnnotationProjection,
  type BlockOrigin,
} from "@docs-sdk-dev/reader/composition"
export {
  affectedViews,
  composeContent,
  composeView,
  detachFragment,
  type AnnotationProjection,
  type BlockOrigin,
  type BlockProjection,
  type ContentProjections,
  type DocumentView,
  type ViewDependency,
} from "@docs-sdk-dev/reader/composition"

export { isMediaBlock, type MediaBlock } from "./content-schema.js"
export { documentPropsJsonSchema, isContentTree, upgradeCustomBlock } from "./content-schema.js"
export { parseContentMarkdown, parseContentMdx } from "./markdown.js"
export { upgradeContentBlocks } from "./content-schema.js"
export type {
  ContentExtensionSchemas,
  AttributeSchema,
  InlineAnnotation,
  Inline,
  TableAlignment,
  ParagraphBlock,
  ListBlock,
  LiteralBlock,
  JsonValue,
  DocumentProp,
  FragmentInclude,
  ContentReference,
  CustomBlock,
  InstanceBlock,
  ContentBlock,
  ContentTree,
  CustomBlockSchema,
} from "./content-schema.js"
/** Project resolved blocks together so heading anchors and Markdown link definitions have document scope. */
export function projectContent(
  content: {
    schemaVersion: 1
    blocks: readonly LiteralBlock[]
    renderGroups?: readonly import("@docs-sdk-dev/reader/composition").ContentRenderGroup[]
    losses?: readonly ProjectionLoss[]
  },
  options: {
    annotations?: ReadonlyMap<string, AnnotationProjection>
    source?: string
    origin?: BlockOrigin
    renderPlan?: boolean
  } = {},
) {
  const losses: ProjectionLoss[] = []
  const result = projectContentBlocks(
    content.blocks,
    options.annotations,
    options.source ?? "content.md",
    losses,
    options.origin,
    undefined,
    { renderGroups: content.renderGroups, renderPlan: options.renderPlan },
  )
  return {
    ...result,
    losses: [
      ...result.losses,
      ...losses,
      ...(content.losses ?? content.blocks.flatMap(blockLosses)),
    ],
  }
}

export {
  content,
  createContent,
  defineContentType,
  type ContentOutlineContribution,
  type ContentType,
} from "./content-registry.js"

type ProjectionTarget = "markdown" | "html" | "search"
type ResolvedContent = Parameters<typeof projectContent>[0]
type ProjectionOptions = NonNullable<Parameters<typeof projectContent>[1]>

interface ProjectionInput {
  readonly content: ResolvedContent
  readonly markdown: string
  readonly html: string
  readonly search: string
}
interface CustomTarget<Name extends string, Output> {
  readonly name: Name
  readonly project: (input: ProjectionInput) => Output
}

export function defineProjectionTarget<const Name extends string, Output>(
  name: Name,
  project: (input: ProjectionInput) => Output,
): CustomTarget<Name, Output> {
  if (!name.trim() || ["markdown", "html", "search"].includes(name))
    throw new Error("Expected a distinct custom projection target name.")
  return { name, project }
}

type Target = ProjectionTarget | CustomTarget<string, unknown>
type TargetOutputs<T extends Target> = {
  [
    P in T as P extends string ? P : P extends CustomTarget<infer N, unknown> ? N : never
  ]: P extends CustomTarget<string, infer O> ? O : string
}

/** Emit requested representations and share each computed built-in projection with custom targets. */
export function projectTargets<const T extends Target>(
  content: ResolvedContent,
  targets: readonly T[],
  options: ProjectionOptions = {},
) {
  if (!targets.length) throw new Error("Select at least one projection target.")
  const losses: ProjectionLoss[] = []
  const prepared = prepareContentBlocks(
    content.blocks,
    options.annotations,
    options.source ?? "content.md",
    losses,
    options.origin,
    undefined,
    { renderGroups: content.renderGroups },
  )
  const used = new Set<ProjectionTarget>()
  let html: string | undefined
  let search: string | undefined
  const input: ProjectionInput = {
    content,
    get markdown() {
      used.add("markdown")
      return prepared.markdown
    },
    get html() {
      used.add("html")
      return (html ??= prepared.web().html)
    },
    get search() {
      used.add("search")
      return (search ??= prepared.search())
    },
  }
  const outputs = new Map<string, unknown>()
  for (const target of new Set<Target>(targets)) {
    const name = typeof target === "string" ? target : target.name
    if (outputs.has(name)) throw new Error("Duplicate projection target: " + name)
    if (typeof target === "string" && !["markdown", "html", "search"].includes(target))
      throw new Error("Unknown projection target: " + target)
    outputs.set(name, typeof target === "string" ? input[target] : target.project(input))
  }
  return {
    outputs: Object.fromEntries(outputs) as TargetOutputs<T>,
    links: prepared.links ?? [],
    losses: [
      ...prepared.losses,
      ...losses,
      ...(content.losses ?? content.blocks.flatMap(blockLosses)),
    ].filter((loss) =>
      loss.target === "web" ? used.has("html") : used.has("markdown") || used.has("search"),
    ),
  }
}
