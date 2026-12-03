import { createElement, Fragment, type ReactElement } from "react"
import { anchoredMarkdown, documentAnchorId, outlineLayout } from "@docs-sdk-dev/web/document"
import type { DocumentState } from "@docs-sdk-dev/web/runtime"
import { Outline } from "./outline.js"

type Exact = Extract<DocumentState, { status: "exact" }>

export function portableMarkdown(
  document: Exact["document"],
  markdown: string,
  section?: string,
  prefix?: string,
) {
  return createElement(
    "pre",
    null,
    anchoredMarkdown(document, markdown, section).map(({ offset, text, anchors }) =>
      createElement(
        Fragment,
        { key: offset + ":" + anchors.length },
        ...anchors.map((anchor) =>
          createElement("span", { key: anchor, id: documentAnchorId(anchor, prefix) }),
        ),
        text,
      ),
    ),
  )
}

export function portableOutlineList(entries: Parameters<typeof outlineLayout>[0], prefix?: string) {
  function list(nodes: ReturnType<typeof outlineLayout>): ReactElement {
    return createElement(
      Outline.List,
      null,
      nodes.map((node) =>
        "entry" in node
          ? createElement(
              Outline.Item,
              { key: node.entry.anchor },
              createElement(Outline.Label, {
                entry: node.entry,
                target: documentAnchorId(node.entry.anchor, prefix),
              }),
              node.children.length ? list(node.children) : null,
            )
          : createElement(
              Outline.Item,
              { key: node.group, "data-outline-group": node.group } as Parameters<
                typeof Outline.Item
              >[0],
              createElement("span", null, node.group),
              list(node.children),
            ),
      ),
    )
  }
  return list(outlineLayout(entries))
}

export function portableOutline(
  entries: Parameters<typeof outlineLayout>[0],
  prefix: string | undefined,
  attributes: Parameters<typeof Outline.Root>[0],
) {
  return entries.length
    ? createElement(Outline.Root, attributes, portableOutlineList(entries, prefix))
    : null
}
