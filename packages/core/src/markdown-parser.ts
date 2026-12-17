import { unified } from "unified"
import remarkParse from "remark-parse"
import remarkGfm from "remark-gfm"

const createParser = () => unified().use(remarkParse).use(remarkGfm)
// Query-only browser bundles can discard the compiler and its Markdown grammar.
export const markdownParser = /* @__PURE__ */ createParser()

/** The same visible words are used whether the producer still owns the tree or the index parses emitted Markdown. */
export function visibleMarkdownText(
  tree: ReturnType<typeof markdownParser.parse>,
  includeCode: boolean,
) {
  const words: string[] = []
  function visit(node: (typeof tree.children)[number]) {
    if (
      (node as { type: string; hidden?: boolean }).type === "docsWhen" &&
      (node as { hidden?: boolean }).hidden
    )
      return
    if (node.type === "text" || node.type === "inlineCode" || (includeCode && node.type === "code"))
      words.push(node.value)
    else if (node.type === "image" || node.type === "imageReference") words.push(node.alt ?? "")
    else if ("children" in node) node.children.forEach(visit)
  }
  tree.children.forEach(visit)
  return words.join(" ").replace(/\s+/g, " ").trim()
}

/** Preserve a parser-confirmed plain paragraph without adding fields to a public artifact. */
export const plainParagraphs = new WeakMap<object, string>()

export function copyPlainParagraph<T extends object>(source: object, target: T): T {
  const text = plainParagraphs.get(source)
  if (text !== undefined) plainParagraphs.set(target, text)
  return target
}

/** Locate headings in the published Markdown using the compiler's block grammar. */
export function headingPositions(markdown: string) {
  return treeHeadingPositions(markdownParser.parse(markdown), 0)
}
export function treeHeadingPositions(
  tree: ReturnType<typeof markdownParser.parse>,
  leadingLines: number,
) {
  const positions: { line: number; depth: number }[] = []
  function visit(node: ReturnType<typeof markdownParser.parse>["children"][number]) {
    if (node.type === "heading" && node.position)
      positions.push({ line: node.position.start.line - 1 - leadingLines, depth: node.depth })
    else if ("children" in node) node.children.forEach(visit)
  }
  tree.children.forEach(visit)
  return positions
}

/** Keep parse evidence only as long as the compiled projection is reachable. Disk-loaded projections parse on demand. */
export const projectedHeadings = new WeakMap<
  readonly unknown[],
  {
    text: string
    positions: ReturnType<typeof headingPositions>
    words: { include: string; exclude: string }
  }
>()

/**
 * Parse evidence for an artifact's exact Markdown. The compiler records it when the emitted text is the authored text.
 * Otherwise it is parsed here once, so the manifest and the search index do not each parse the same text.
 */
export function artifactEvidence(artifact: { markdown: string; headings?: readonly unknown[] }) {
  if (!artifact.headings) return undefined
  const text = artifact.markdown + "\n"
  const existing = projectedHeadings.get(artifact.headings)
  if (existing) return existing.text === text ? existing : undefined
  const tree = markdownParser.parse(text)
  const evidence = {
    text,
    positions: treeHeadingPositions(tree, 0),
    words: { include: visibleMarkdownText(tree, true), exclude: visibleMarkdownText(tree, false) },
  }
  projectedHeadings.set(artifact.headings, evidence)
  return evidence
}

/** Map rendered anchors to whole-line ranges in the exact emitted section text. */
export function headingRanges(
  markdown: string,
  section: {
    title?: string
    headings?: readonly unknown[]
    headingIndexes?: { count: number; indexes: number[] }
  },
  locate = headingPositions,
): [number, number][] {
  const positions = locate(markdown).slice(section.title ? 1 : 0)
  if (positions.length !== (section.headingIndexes?.count ?? section.headings?.length)) return []
  const lineStarts = [0]
  for (
    let offset = markdown.indexOf("\n");
    offset !== -1;
    offset = markdown.indexOf("\n", offset + 1)
  )
    lineStarts.push(offset + 1)
  const ranges: [number, number][] = []
  const ancestors: number[] = []
  for (const [index, position] of positions.entries()) {
    const start = lineStarts[position.line]!
    while (ancestors.length && positions[ancestors.at(-1)!]!.depth >= position.depth)
      ranges[ancestors.pop()!]![1] = start
    ranges.push([start, markdown.length])
    ancestors.push(index)
  }
  return section.headingIndexes?.indexes.map((index) => ranges[index]!) ?? ranges
}

/** The file name a code block's meta gives it, as in ```ts title="config.ts"; quotes are optional for one word. */
export function codeTitle(meta: string | null | undefined) {
  const match = /(?:^|\s)title=(?:"([^"]*)"|'([^']*)'|([^\s"']+))/.exec(meta ?? "")
  return match ? (match[1] ?? match[2] ?? match[3])!.trim() || undefined : undefined
}
