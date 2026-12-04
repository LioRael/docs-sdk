import { postprocess, parse, preprocess } from "micromark"
import { decodeString } from "micromark-util-decode-string"
import { type Jsx, semanticMedia } from "./markdown-components.js"
import { parseMdx } from "./markdown-mdx.js"
import { parser } from "./markdown-renderer.js"

/**
 * Links and link definitions in Markdown or MDX, from the syntax tree, so text inside code is never mistaken for a
 * link. Includes the destinations of semantic cards and media. Lines account for removed frontmatter.
 */
export function markdownLinks(
  text: string,
  options: { mdx?: boolean; lineOffset?: number; sourceRanges?: boolean } = {},
) {
  type Position = { start: { line: number; offset: number }; end: { offset: number } }
  type Range = { start: number; end: number }
  const links: {
    url: string
    line?: number
    image?: true
    media?: true
    range?: Range
    pathRange?: Range
  }[] = []
  const lineOf = (position?: Position) =>
    position ? position.start.line + (options.lineOffset ?? 0) : undefined
  function destination(position: Position, kind: string) {
    const start = position.start.offset
    const source = text.slice(start, position.end.offset)
    if (kind === "attribute" || kind === "media") {
      const prefix = /^(?:href|src|transcript)\s*=\s*(["'])/.exec(source)
      if (prefix && source.endsWith(prefix[1]!))
        return { start: start + prefix[0].length, end: position.end.offset - 1 }
      return
    }
    const events = postprocess(
      parse()
        .document()
        .write(preprocess()(source, undefined, true)),
    )
    const type = kind === "definition" ? "definitionDestinationString" : "resourceDestinationString"
    // Nested images precede their enclosing link's destination in the token stream.
    const token = events.findLast(([event, token]) => event === "enter" && token.type === type)?.[1]
    if (token) return { start: start + token.start.offset, end: start + token.end.offset }
  }
  function pathRange(range: Range, url: string, kind: string) {
    const split = url.search(/[?#]/)
    if (split < 0) return range
    const path = url.slice(0, split)
    const raw = text.slice(range.start, range.end)
    if (raw === url) return { start: range.start, end: range.start + split }
    // Count decoded characters only up to the path boundary. The query and fragment stay verbatim in the source.
    const token = /&(?:#\d{1,7}|#x[\da-f]{1,6}|[a-z][\da-z]{0,30});|\\[!-/:-@[-`{-~]|[\s\S]/giy
    let decoded = ""
    while (decoded.length < path.length) {
      const match = token.exec(raw)
      if (!match) return
      if (
        (kind === "attribute" || kind === "media") &&
        match[0].startsWith("\\") &&
        match[0].length === 2
      ) {
        decoded += "\\"
        token.lastIndex--
      } else decoded += decodeString(match[0])
    }
    if (decoded === path) return { start: range.start, end: range.start + token.lastIndex }
  }
  const definitions = new Map<string, (typeof links)[number]>()
  const imageReferences = new Set<string>()
  function record(url: string, kind: string, position?: Position) {
    const range = options.sourceRanges && position ? destination(position, kind) : undefined
    const path = range && pathRange(range, url, kind)
    const link = {
      url,
      line: lineOf(position),
      ...(kind === "image" && { image: true as const }),
      ...(kind === "media" && { media: true as const }),
      ...(range && { range }),
      ...(path && { pathRange: path }),
    }
    links.push(link)
    return link
  }
  function visit(node: {
    type: string
    identifier?: string
    url?: string
    name?: string
    attributes?: (NonNullable<Jsx["attributes"]>[number] & { position?: Position })[]
    children?: Parameters<typeof visit>[0][]
    position?: Position
  }) {
    if (
      (node.type === "link" || node.type === "definition" || node.type === "image") &&
      node.url !== undefined
    ) {
      const link = record(node.url, node.type, node.position)
      if (node.type === "definition" && node.identifier && !definitions.has(node.identifier))
        definitions.set(node.identifier, link)
    }
    if (node.type === "imageReference" && node.identifier) imageReferences.add(node.identifier)
    if (
      (node.type === "mdxJsxFlowElement" || node.type === "mdxJsxTextElement") &&
      node.name === "Card"
    ) {
      const href = node.attributes?.find(
        (attribute) => attribute.type === "mdxJsxAttribute" && attribute.name === "href",
      )
      if (typeof href?.value === "string") record(href.value, "attribute", href.position)
    }
    if (semanticMedia(node))
      for (const attr of node.attributes ?? []) {
        if (typeof attr.value === "string" && (attr.name === "src" || attr.name === "transcript"))
          record(attr.value, attr.name === "src" ? "media" : "attribute", attr.position)
      }
    if (Array.isArray(node.children))
      node.children.forEach((child) => visit(child as Parameters<typeof visit>[0]))
  }
  visit((options.mdx ? parseMdx(text) : parser.parse(text)) as never)
  for (const id of imageReferences) {
    const link = definitions.get(id)
    if (link) link.image = true
  }
  return links
}
