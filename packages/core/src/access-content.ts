import { accessRules, type AccessRule, type AccessRules } from "./access.js"
import type { ContentBlock, ContentTree } from "./content-schema.js"
import { markdownParser } from "./markdown-parser.js"
import { DocsError } from "./model.js"

export function sectionAccess(
  value: Readonly<Record<string, AccessRule>> | undefined,
  ids: readonly string[],
  source: string,
) {
  const result = new Map<string, AccessRules>()
  if (value === undefined) return result
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new DocsError("DOCS_ACCESS_INVALID", "Map section IDs to access rules.", {
      source,
      field: "sectionAccess",
    })
  for (const [id, rule] of Object.entries(value)) {
    if (!ids.includes(id) || rule === undefined)
      throw new DocsError(
        "DOCS_ACCESS_INVALID",
        `Expected an access rule for an existing section, got ${id}.`,
        { source, field: "sectionAccess" },
      )
    result.set(id, accessRules(rule, source))
  }
  return result
}

function nestedBlocks(block: ContentBlock): readonly ContentBlock[] {
  if (block.type === "list") return block.items.flatMap((item) => item.blocks)
  if (block.type === "blockquote") return block.blocks
  if (block.type === "slot") return block.fallback
  if (block.type === "custom") return block.children ?? []
  if (block.type === "include") return Object.values(block.overrides ?? {}).flat()
  return []
}

export function contentAccessSegments(content: ContentTree, source: string) {
  for (const block of content.blocks) {
    function validate(item: ContentBlock, topLevel: boolean) {
      if (!topLevel && item.access !== undefined)
        throw new DocsError(
          "DOCS_ACCESS_UNSUPPORTED",
          "Apply access to the entire enclosing content block.",
          { source },
        )
      if (item.type === "markdown" && markdownAccessSegments(item.value, source))
        throw new DocsError(
          "DOCS_ACCESS_UNSUPPORTED",
          "Use the block's access field in structured content.",
          { source },
        )
      for (const child of nestedBlocks(item)) validate(child, false)
    }
    validate(block, true)
  }
  if (!content.blocks.some((block) => block.access !== undefined)) return undefined
  const result: { content: ContentTree; access: AccessRules; blockId?: string }[] = []
  let publicBlocks: ContentBlock[] = []
  function flush() {
    if (publicBlocks.length)
      result.push({ content: { ...content, blocks: publicBlocks }, access: [] })
    publicBlocks = []
  }
  for (const { access, ...block } of content.blocks) {
    if (access === undefined) publicBlocks.push(block)
    else {
      flush()
      result.push({
        content: { ...content, blocks: [block] },
        access: accessRules(access, source),
        blockId: block.blockId,
      })
    }
  }
  flush()
  return result
}

const opener = /:::restricted(?:\b|\{)/

export function markdownAccessSegments(text: string, source: string) {
  if (!opener.test(text)) return undefined
  const lines = text.split("\n")
  const code = new Set<number>()
  const html = new Set<number>()
  const tree = markdownParser.parse(text)
  function visit(node: (typeof tree.children)[number]) {
    const literal = node.type === "code" ? code : node.type === "html" ? html : undefined
    if (literal && node.position)
      for (let line = node.position.start.line; line <= node.position.end.line; line++)
        literal.add(line - 1)
    if ("children" in node) node.children.forEach(visit)
  }
  tree.children.forEach(visit)
  const result: { text: string; access: AccessRules }[] = []
  let start = 0
  let access: AccessRules = []
  let found = false
  let nested = 0
  let stray: number | undefined
  function append(end: number) {
    const value = lines.slice(start, end).join("\n")
    if (access.length && !value.trim())
      throw new DocsError("DOCS_ACCESS_INVALID", "Restricted content must contain a block.", {
        source,
        line: start,
      })
    if (value.trim()) result.push({ text: "\n".repeat(start) + value, access })
  }
  for (const [index, line] of lines.entries()) {
    if (code.has(index)) continue
    const marker = line.trimEnd()
    if (html.has(index) && !/^\s*(?:>\s*)*:::restricted\b/.test(marker)) continue
    if (/^:::(?:scope|example)[ \t]/.test(marker)) {
      nested++
      continue
    }
    if (access.length && /^\s*:::[A-Za-z]/.test(marker) && !opener.test(marker))
      throw new DocsError(
        "DOCS_ACCESS_UNSUPPORTED",
        "Close the restricted block before another directive.",
        { source, line: index + 1 },
      )
    if (marker === ":::") {
      if (nested) nested--
      else if (access.length) {
        append(index)
        access = []
        start = index + 1
      } else stray ??= index + 1
      continue
    }
    if (!/^\s*(?:>\s*|[-+*]\s+|\d+[.)]\s+)*:::restricted\b/.test(marker)) continue
    const name = /^:::restricted\{access="([A-Za-z][A-Za-z0-9_.:-]*)"\}$/.exec(marker)?.[1]
    if (!name || access.length || nested || html.has(index))
      throw new DocsError(
        "DOCS_ACCESS_INVALID",
        'Use a top-level :::restricted{access="policy"} block.',
        { source, line: index + 1 },
      )
    append(index)
    start = index + 1
    access = accessRules(name, source)
    found = true
  }
  if (!found) return undefined
  if (access.length)
    throw new DocsError("DOCS_ACCESS_INVALID", "Close restricted content with :::.", {
      source,
      line: start,
    })
  if (stray !== undefined)
    throw new DocsError("DOCS_ACCESS_INVALID", "Unexpected ::: in restricted Markdown.", {
      source,
      line: stray,
    })
  append(lines.length)
  return result
}
