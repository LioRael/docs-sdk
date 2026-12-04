import { type MediaBlock, mediaUrl } from "./content-schema.js"
import { type Node } from "./markdown-renderer.js"

import { type MarkdownInline } from "./markdown-content.js"
import { type ProjectionLoss } from "./model.js"

export function mediaParagraph(media: MediaBlock, position?: Node["position"]): MediaParagraph {
  const links = [media, ...(media.transcript ? [media.transcript] : [])]
  return {
    type: "paragraph",
    position,
    data: { docsMedia: media.kind },
    children: links.flatMap(({ url, title }, i): MarkdownInline[] => [
      ...(i ? [{ type: "text" as const, value: " · " }] : []),
      { type: "link", url: mediaUrl(url)!, position, children: [{ type: "text", value: title }] },
    ]),
  }
}
export function prepareMediaHtml(node: MediaParagraph) {
  const first = node.children[0] as Extract<MarkdownInline, { type: "link" }>
  node.data.hName = "figure"
  node.data.hChildren = [
    {
      type: "element",
      tagName: node.data.docsMedia,
      properties: {
        controls: true,
        preload: "none",
        ariaLabel: first.children[0]!.type === "text" ? first.children[0]!.value : undefined,
        src: first.url,
      },
      children: [],
    },
    {
      type: "element",
      tagName: "figcaption",
      properties: {},
      children: node.children.map((child) =>
        child.type === "link"
          ? {
              type: "element" as const,
              tagName: "a",
              properties: { href: child.url },
              children: child.children.map((text) => ({
                type: "text" as const,
                value: text.type === "text" ? text.value : "",
              })),
            }
          : { type: "text" as const, value: child.type === "text" ? child.value : "" },
      ),
    },
  ]
}
export function mediaLoss(kind: MediaBlock["kind"], source: string, line?: number): ProjectionLoss {
  return {
    target: "markdown",
    kind: "media-player",
    severity: "info",
    source,
    line,
    message: `Rendered the ${kind} player as a file link.`,
  }
}

export type MediaParagraph = Extract<Node, { type: "paragraph" }> & {
  data: { docsMedia: MediaBlock["kind"] }
}
