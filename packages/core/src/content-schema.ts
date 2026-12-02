export * from "@docs-sdk-dev/reader/content-schema"

import { isContentTree, type LiteralBlock } from "@docs-sdk-dev/reader/content-schema"

/** Resolved portable blocks can be projected without consulting a document or extension registry. */
export function isLiteralProjection(blocks: unknown): blocks is readonly LiteralBlock[] {
  return Array.isArray(blocks) && blocks.length > 0 && isContentTree({ schemaVersion: 1, blocks })
    && blocks.every(block => ["markdown", "media", "paragraph", "heading", "list", "blockquote", "codeBlock", "table"].includes(block.type))
}
