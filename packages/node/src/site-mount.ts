import { parse, serialize, type DefaultTreeAdapterTypes } from "parse5"
import { markdownLinks } from "@docs-sdk-dev/core"

const local = (url: string) => url.startsWith("/") && !url.startsWith("//")
const urlAttributes = new Set([
  "href",
  "src",
  "poster",
  "action",
  "formaction",
  "data-docs-search-index",
  "data-docs-root",
  "data-docs-markdown",
])

// A srcset URL extends to whitespace, including commas inside data URLs. A trailing comma ends a candidate.
function mountCandidates(value: string, prefix: string) {
  const starts: number[] = []
  let at = 0
  while (at < value.length) {
    while (at < value.length && /[\s,]/.test(value[at]!)) at++
    const start = at
    while (at < value.length && !/\s/.test(value[at]!)) at++
    if (local(value.slice(start, at))) starts.push(start)
    if (value[at - 1] === ",") continue
    while (at < value.length && value[at] !== ",") at++
  }
  for (const start of starts.reverse()) value = value.slice(0, start) + prefix + value.slice(start)
  return value
}

export function mountHtml(html: string, prefix: string) {
  const tree = parse(html)
  function visit(node: DefaultTreeAdapterTypes.Node) {
    if ("attrs" in node)
      for (const attr of node.attrs) {
        if (urlAttributes.has(attr.name) && local(attr.value)) attr.value = prefix + attr.value
        if (attr.name === "srcset" || attr.name === "imagesrcset")
          attr.value = mountCandidates(attr.value, prefix)
      }
    if ("content" in node) visit(node.content)
    if ("childNodes" in node) node.childNodes.forEach(visit)
  }
  visit(tree)
  return serialize(tree)
}

export function mountMarkdown(markdown: string, prefix: string) {
  const starts = markdownLinks(markdown, { sourceRanges: true }).flatMap((link) =>
    local(link.url) && link.range ? [link.range.start] : [],
  )
  for (const start of starts.sort((a, b) => b - a))
    markdown = markdown.slice(0, start) + prefix + markdown.slice(start)
  return markdown
}
