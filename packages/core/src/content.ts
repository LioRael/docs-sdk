import { prepareContentBlocks, projectContentBlocks } from "./markdown.js"
import type { ProjectionLoss } from "./model.js"
import type { LiteralBlock } from "./content-schema.js"
import { blockLosses, type AnnotationProjection, type BlockOrigin } from "@docs-sdk-dev/reader/composition"
export { affectedViews, composeView, detachFragment, type AnnotationProjection, type BlockOrigin, type BlockProjection,
  type ContentProjections, type DocumentView, type ViewDependency } from "@docs-sdk-dev/reader/composition"

export { isMediaBlock, type MediaBlock } from "./content-schema.js"
export { isContentTree, upgradeCustomBlock } from "./content-schema.js"
export { parseContentMarkdown, parseContentMdx } from "./markdown.js"
export { upgradeContentBlocks } from "./content-schema.js"
export type { ContentExtensionSchemas, AttributeSchema, InlineAnnotation, Inline, TableAlignment, ParagraphBlock, ListBlock, LiteralBlock, JsonValue, ParameterValue,
  FragmentParameter, FragmentInclude, ContentReference, CustomBlock, InstanceBlock, ContentBlock, ContentTree, CustomBlockSchema } from "./content-schema.js"
/** Project resolved blocks together so heading anchors and Markdown link definitions have document scope. */
export function projectContent(content: { schemaVersion: 1; blocks: readonly LiteralBlock[]; renderGroups?: readonly import("@docs-sdk-dev/reader/composition").ContentRenderGroup[]; losses?: readonly ProjectionLoss[] },
  options: { annotations?: ReadonlyMap<string, AnnotationProjection>; source?: string; origin?: BlockOrigin } = {}) {
  const losses: ProjectionLoss[] = []
  const result = projectContentBlocks(content.blocks, options.annotations, options.source ?? "content.md", losses, options.origin, undefined, { renderGroups: content.renderGroups })
  return { ...result, losses: [...result.losses, ...losses, ...(content.losses ?? content.blocks.flatMap(blockLosses))] }
}

export { content, createContent, defineContentType, type ContentType } from "./content-registry.js"

type ProjectionTarget = "markdown" | "html" | "search"
type ResolvedContent = Parameters<typeof projectContent>[0]
type ProjectionOptions = NonNullable<Parameters<typeof projectContent>[1]>

/** Emit only the requested representations from a single prepared Markdown tree. */
export function projectTargets<const T extends ProjectionTarget>(content: ResolvedContent, targets: readonly T[], options: ProjectionOptions = {}) {
  const losses: ProjectionLoss[] = []
  const selected = new Set<ProjectionTarget>(targets)
  if (!selected.size) throw new Error("Select at least one projection target.")
  const prepared = prepareContentBlocks(content.blocks, options.annotations, options.source ?? "content.md", losses, options.origin)
  const outputs = Object.fromEntries([...new Set(targets)].map(target => {
    switch (target) {
      case "markdown": return [target, prepared.markdown]
      case "html": return [target, prepared.web().html]
      case "search": return [target, prepared.search()]
      default: throw new Error("Unknown projection target: " + target)
    }
  })) as Record<T, string>
  return { outputs, links: prepared.links ?? [], losses: [...prepared.losses, ...losses, ...(content.losses ?? content.blocks.flatMap(blockLosses))]
    .filter(loss => loss.target === "web" ? selected.has("html") : selected.has("markdown") || selected.has("search")) }
}
