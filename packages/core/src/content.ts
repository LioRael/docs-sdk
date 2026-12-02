import { projectContentBlocks } from "./markdown.js"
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
export function projectContent(content: { schemaVersion: 1; blocks: readonly LiteralBlock[]; losses?: readonly ProjectionLoss[] },
  options: { annotations?: ReadonlyMap<string, AnnotationProjection>; source?: string; origin?: BlockOrigin } = {}) {
  const losses: ProjectionLoss[] = []
  const result = projectContentBlocks(content.blocks, options.annotations, options.source ?? "content.md", losses, options.origin)
  return { ...result, losses: [...result.losses, ...losses, ...(content.losses ?? content.blocks.flatMap(blockLosses))] }
}

export { content, createContent, defineContentType, type ContentType } from "./content-registry.js"
