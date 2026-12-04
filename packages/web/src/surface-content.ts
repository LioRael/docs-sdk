import { parseFragment, serialize, type DefaultTreeAdapterTypes as HTML } from "parse5"
import type { Document } from "@docs-sdk-dev/core"
import { documentAnchorId, anchorHref, fragmentAnchor } from "./anchor-navigation.js"

const idReferences = new Set([
  "aria-activedescendant",
  "aria-controls",
  "aria-describedby",
  "aria-details",
  "aria-errormessage",
  "aria-flowto",
  "aria-labelledby",
  "aria-owns",
  "for",
  "form",
  "headers",
  "list",
  "popovertarget",
])

export function surfaceContent(
  document: Document,
  section: string | undefined,
  prefix: string | undefined,
) {
  const selected = document.sections.filter((item) => section === undefined || item.id === section)
  const parsed = selected.map((item) => ({
    id: documentAnchorId(item.id, prefix),
    section: item.id,
    title: item.title,
    markup: parseFragment(item.artifacts.map(({ html }) => html).join("\n")),
  }))
  const ids = new Map(selected.map(({ id }) => [id, documentAnchorId(id, prefix)]))
  function visit(node: HTML.Node, transform: (element: HTML.Element) => void) {
    if ("attrs" in node) transform(node)
    if ("content" in node) visit((node as HTML.Template).content, transform)
    if ("childNodes" in node) for (const child of node.childNodes) visit(child, transform)
  }
  for (const { markup } of parsed)
    visit(markup, (element) => {
      const id = element.attrs.find(({ name }) => name === "id")
      if (id) {
        const scoped = documentAnchorId(id.value, prefix)
        ids.set(id.value, scoped)
        id.value = scoped
      }
    })
  return parsed.map(({ markup, ...item }) => {
    visit(markup, (element) => {
      for (const attr of element.attrs) {
        if (attr.name === "href") {
          const fragment = fragmentAnchor(attr.value)
          const target = fragment && ids.get(fragment)
          if (target) attr.value = anchorHref(target)
        } else if (idReferences.has(attr.name)) {
          attr.value = attr.value
            .split(/\s+/u)
            .map((id) => ids.get(id) ?? id)
            .join(" ")
        }
      }
    })
    return { ...item, html: serialize(markup) }
  })
}
