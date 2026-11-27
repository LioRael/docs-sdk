import { findNodeAtLocation, parseTree, printParseErrorCode, type Node, type ParseError } from "jsonc-parser"
import { isContentTree } from "./content-schema.js"
import { DocsError } from "./model.js"

/** Decode native content with exact UTF-16 source ranges for the top-level blocks. */
export function parseContentJson(source: string, file?: string) {
  function invalid(message: string, offset: number): never {
    throw new DocsError("DOCS_CONTENT_JSON", message, { source: file, line: source.slice(0, offset).split(/\r\n?|\n/).length })
  }
  const errors: ParseError[] = []
  const root = parseTree(source, errors, { disallowComments: true, allowTrailingComma: false })
  if (!root || errors.length) {
    const error = errors[0]
    return invalid(error ? printParseErrorCode(error.error) : "Expected a content object.", error?.offset ?? 0)
  }
  function uniqueKeys(node: Node) {
    if (!node.children) return
    if (node.type === "object") {
      const keys = new Set<string>()
      for (const property of node.children) {
        const key = property.children![0]!
        if (keys.has(key.value)) invalid("Duplicate property " + JSON.stringify(key.value) + ".", key.offset)
        keys.add(key.value)
      }
    }
    node.children.forEach(uniqueKeys)
  }
  uniqueKeys(root)
  let content: unknown
  try { content = JSON.parse(source) } catch { return invalid("Expected strict JSON.", 0) }
  const blocks = findNodeAtLocation(root, ["blocks"])
  if (!isContentTree(content) || blocks?.type !== "array") return invalid("Expected a version 1 content tree with valid blocks.", blocks?.offset ?? root.offset)
  const ranges = (blocks.children ?? []).map(node => ({ start: node.offset, end: node.offset + node.length }))
  return { source, content, ranges }
}

/** Replace only the reviewed block's original slice. The replacement is one complete JSON block with the same address. */
export function replaceContentJsonBlock(source: string, edit: { blockId: string; expected: string; replacement: string }, file?: string) {
  const { content, ranges } = parseContentJson(source, file)
  const index = content.blocks.findIndex(block => block.blockId === edit.blockId)
  const range = ranges[index]
  if (!range || source.slice(range.start, range.end) !== edit.expected)
    throw new DocsError("DOCS_EDIT_INVALID", "The addressed JSON block is missing or differs from the reviewed source.", { source: file })
  let block: unknown
  try { block = JSON.parse(edit.replacement) } catch { throw new DocsError("DOCS_EDIT_INVALID", "Expected one JSON block.", { source: file }) }
  if (!block || typeof block !== "object" || !("blockId" in block) || block.blockId !== edit.blockId)
    throw new DocsError("DOCS_EDIT_INVALID", "The replacement must retain the block ID.", { source: file })
  const next = source.slice(0, range.start) + edit.replacement + source.slice(range.end)
  return parseContentJson(next, file)
}
