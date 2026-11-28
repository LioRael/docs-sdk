import { findNodeAtLocation, parseTree, printParseErrorCode, type Node, type ParseError } from "jsonc-parser"
import { isContentTree, upgradeCustomBlock, type ContentBlock, type CustomBlockSchema, type InstanceBlock } from "./content-schema.js"
import { DocsError } from "./model.js"

function decode(source: string, file?: string) {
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
  if (!isContentTree(content) || blocks?.type !== "array") {
    const version = findNodeAtLocation(root, ["schemaVersion"])
    if (!version) return invalid("Missing content schemaVersion.", root.offset)
    if (version.type !== "number" || version.value !== 1)
      return invalid("Unsupported content schemaVersion " + (version.type === "number" ? version.value : version.type) + "; expected 1.", version.offset)
    if (blocks?.type !== "array") return invalid("Expected an array of content blocks.", blocks?.offset ?? root.offset)
    // Inspect individual nodes only on a failed decode. The canonical schema still decides what is valid.
    const tree = content as { blocks: unknown[] }
    const ids = new Set<string>()
    for (const [index, node] of (blocks.children ?? []).entries()) {
      const single = { schemaVersion: 1, blocks: [tree.blocks[index]] }
      if (!isContentTree(single)) return invalid(`Invalid content block at blocks[${index}].`, node.offset)
      const id = single.blocks[0]!.blockId
      if (id !== undefined) {
        if (ids.has(id)) return invalid(`Duplicate block ID ${JSON.stringify(id)}.`, findNodeAtLocation(node, ["blockId"])!.offset)
        ids.add(id)
      }
    }
    return invalid("Invalid content parameters.", findNodeAtLocation(root, ["parameters"])?.offset ?? root.offset)
  }
  const ranges = (blocks.children ?? []).map(node => ({ start: node.offset, end: node.offset + node.length }))
  return { parsed: { source, content, ranges }, blocks }
}

/** Decode native content with exact UTF-16 source ranges for the top-level blocks. */
export function parseContentJson(source: string, file?: string) {
  return decode(source, file).parsed
}

/** Enumerate authored blocks in source order, including locally owned nested blocks. Ranges use UTF-16 offsets. */
export function inspectContentJsonBlocks(source: string, file?: string) {
  const { parsed, blocks } = decode(source, file)
  const result: { blockIndex?: number; blockId?: string; path: (string | number)[]; type: ContentBlock["type"]; start: number; end: number }[] = []
  parsed.content.blocks.forEach((root, blockIndex) => {
    function visit(block: ContentBlock, node: Node, path: (string | number)[]) {
      result.push({ ...(root.blockId === undefined ? { blockIndex } : { blockId: root.blockId }), path, type: block.type,
        start: node.offset, end: node.offset + node.length })
      function children(items: readonly ContentBlock[], keys: (string | number)[]) {
        const container = findNodeAtLocation(node, keys)!
        items.forEach((child, index) => visit(child, container.children![index]!, [...path, ...keys, index]))
      }
      if (block.type === "blockquote") children(block.blocks, ["blocks"])
      if (block.type === "list") block.items.forEach((item, index) => children(item.blocks, ["items", index, "blocks"]))
      if (block.type === "slot") children(block.fallback, ["fallback"])
      if (block.type === "include") {
        const overrides = findNodeAtLocation(node, ["overrides"])
        for (const property of overrides?.children ?? []) {
          const slot = property.children![0]!.value as string
          children(block.overrides![slot]!, ["overrides", slot])
        }
      }
    }
    visit(root, blocks.children![blockIndex]!, [])
  })
  return result
}

export interface ContentJsonEdit {
  blockId: string
  /** Object keys and array indices relative to the addressed block. Omit for a whole-block edit. */
  path?: readonly (string | number)[]
  replacement: string
}

export type PositionalContentJsonEdit = Omit<ContentJsonEdit, "blockId"> & { blockIndex: number }

/** Resolve the exact source range of a native block or nested JSON value. */
export function locateContentJsonValue(source: string, edit: Omit<ContentJsonEdit, "replacement"> | Omit<PositionalContentJsonEdit, "replacement">, file?: string) {
  const { parsed, blocks } = decode(source, file)
  if (("blockId" in edit) === ("blockIndex" in edit) || ("blockId" in edit && typeof edit.blockId !== "string"))
    throw new DocsError("DOCS_EDIT_INVALID", "Choose exactly one block ID or block index.", { source: file })
  const index = "blockIndex" in edit ? edit.blockIndex : parsed.content.blocks.findIndex(block => block.blockId === edit.blockId)
  if (!Number.isSafeInteger(index) || index < 0 || index >= parsed.content.blocks.length)
    throw new DocsError("DOCS_EDIT_INVALID", "The addressed block is missing.", { source: file })
  const blockId = parsed.content.blocks[index]!.blockId
  const block = blocks.children?.[index]
  const target = block && findNodeAtLocation(block, [...edit.path ?? []])
  if (!target) throw new DocsError("DOCS_EDIT_INVALID", "The addressed JSON value is missing.", { source: file })
  return { index, blockId, start: target.offset, end: target.offset + target.length }
}

/** Preview the exact current slice and validate the candidate while preserving the block's identity. */
export function reviewContentJsonEdit(source: string, edit: (ContentJsonEdit | PositionalContentJsonEdit) & { expected?: string }, file?: string) {
  const { index, blockId, start, end } = locateContentJsonValue(source, edit, file)
  const before = source.slice(start, end)
  if (edit.expected !== undefined && before !== edit.expected)
    throw new DocsError("DOCS_EDIT_INVALID", "The addressed JSON value differs from the reviewed source.", { source: file })
  let value: unknown
  try { value = JSON.parse(edit.replacement) } catch { throw new DocsError("DOCS_EDIT_INVALID", "Expected one JSON value.", { source: file }) }
  if (!edit.path?.length && blockId !== undefined && (!value || typeof value !== "object" || !("blockId" in value) || value.blockId !== blockId))
    throw new DocsError("DOCS_EDIT_INVALID", "The replacement must retain the block ID.", { source: file })
  const next = parseContentJson(source.slice(0, start) + edit.replacement + source.slice(end), file)
  if (next.content.blocks[index]?.blockId !== blockId)
    throw new DocsError("DOCS_EDIT_INVALID", "The replacement must retain the block ID.", { source: file })
  return { before, candidate: next }
}

/** Apply a replacement only when the addressed source slice still matches the reviewed text. */
export function replaceContentJsonBlock(source: string, edit: (ContentJsonEdit | PositionalContentJsonEdit) & { expected: string }, file?: string) {
  return reviewContentJsonEdit(source, edit, file).candidate
}

/** Preview every registered block upgrade in an authored tree. Only migrated attributes and version fields change. */
export function upgradeContentJson(source: string, schemas: ReadonlyMap<string, CustomBlockSchema>, file?: string) {
  const { parsed, blocks } = decode(source, file)
  const edits: { start: number; end: number; text: string }[] = []
  function visit(block: InstanceBlock, node: Node) {
    if (block.type === "include") {
      for (const [slot, children] of Object.entries(block.overrides ?? {})) {
        const array = findNodeAtLocation(node, ["overrides", slot])!
        children.forEach((child, i) => visit(child, array.children![i]!))
      }
      return
    }
    if (block.type !== "custom") return
    const schema = schemas.get(block.name)
    if (!schema) return
    let upgraded: ReturnType<typeof upgradeCustomBlock>
    try { upgraded = upgradeCustomBlock(block, schema) } catch (error) {
      throw new DocsError("DOCS_BLOCK_SCHEMA", error instanceof Error ? error.message : String(error),
        { source: file, line: source.slice(0, node.offset).split(/\r\n?|\n/).length })
    }
    if ((block.version ?? 1) === upgraded.version) return
    const attrs = findNodeAtLocation(node, ["attrs"])!
    if (JSON.stringify(block.attrs) !== JSON.stringify(upgraded.attrs))
      edits.push({ start: attrs.offset, end: attrs.offset + attrs.length, text: JSON.stringify(upgraded.attrs) })
    const version = findNodeAtLocation(node, ["version"])
    if (version) edits.push({ start: version.offset, end: version.offset + version.length, text: String(upgraded.version) })
    else {
      const last = node.children!.at(-1)!
      const end = last.offset + last.length
      edits.push({ start: end, end, text: `, "version": ${upgraded.version}` })
    }
  }
  parsed.content.blocks.forEach((block, i) => {
    const node = blocks.children![i]!
    if (block.type === "slot") {
      const fallback = findNodeAtLocation(node, ["fallback"])!
      block.fallback.forEach((child, j) => visit(child, fallback.children![j]!))
    } else visit(block, node)
  })
  if (!edits.length) return parsed
  let cursor = 0
  const parts: string[] = []
  for (const edit of edits.sort((a, b) => a.start - b.start)) {
    parts.push(source.slice(cursor, edit.start), edit.text)
    cursor = edit.end
  }
  return parseContentJson(parts.join("") + source.slice(cursor), file)
}
