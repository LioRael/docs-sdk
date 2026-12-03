import { createElement as h, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import {
  createEditions,
  createNavigation,
  createSemanticReader,
  editionParts,
  pageOutline,
  type EditionPart,
  type Manifest,
} from "@docs-sdk-dev/core/reader"
import type { SemanticIndex } from "@docs-sdk-dev/core"

type Prop = { name: string; type: string; required: boolean; description: string }

/**
 * A documentation page rendered by React from Docs SDK's published contracts only: the manifest for navigation and
 * editions, and the semantic index for typed facts such as a component's props. Nothing here comes from Solid.
 */
export function DocumentPage(props: {
  manifest: Manifest
  semantic: SemanticIndex
  documentKey: string
}) {
  const current = props.manifest.documents.find((document) => document.key === props.documentKey)
  if (!current) throw new Error(`No document ${props.documentKey} in the manifest.`)
  const navigation = createNavigation(props.manifest.documents).for(current)
  const reader = createSemanticReader(props.semantic)
  const component = `component:${current.identity.scope}/${current.identity.id}`
  const facts: Prop[] = reader.relations(component, { type: "contains" }).flatMap((relation) => {
    const resolved = reader.resolve(relation.target, current.identity.dimensions)
    return resolved.status === "exact" ? [resolved.value.data as Prop] : []
  })

  const nav = h(
    "nav",
    { "aria-label": "Documentation" },
    navigation.groups.map((group) =>
      h(
        "section",
        { key: group.scope },
        h("h2", null, group.label),
        h(
          "ul",
          null,
          group.items.map((item) =>
            h(
              "li",
              { key: item.entity },
              h(
                "a",
                { href: item.route, "aria-current": item.current ? "page" : undefined },
                item.title,
              ),
            ),
          ),
        ),
      ),
    ),
  )
  // The same edition parts the Solid site renders, from Core's Editions primitive: React only spreads their attributes.
  const parts = editionParts(createEditions(props.manifest.documents).state(current))
  // Parts use HTML attribute names; React spells hreflang as hrefLang.
  const reactProps = ({ hreflang, ...attrs }: EditionPart["attrs"]) => ({
    ...attrs,
    hrefLang: hreflang,
  })
  const part = (item: EditionPart, key: string) =>
    h(item.element, { key, ...reactProps(item.attrs) }, item.text)
  const editions: ReactNode =
    parts.dimensions.length || parts.list
      ? h(
          "div",
          parts.root,
          parts.dimensions.map((dimension) =>
            h(
              "nav",
              { key: dimension.attrs["data-dimension"], ...dimension.attrs },
              h("span", null, dimension.label),
              h(
                "ul",
                null,
                dimension.choices.map((choice, index) =>
                  h("li", { key: index }, part(choice, String(index))),
                ),
              ),
            ),
          ),
          parts.list
            ? h(
                "details",
                parts.list.attrs,
                h("summary", null, parts.list.summary),
                h(
                  "nav",
                  { "aria-label": parts.list.summary },
                  h(
                    "ul",
                    null,
                    parts.list.items.map((item, index) =>
                      h("li", { key: index }, part(item, String(index))),
                    ),
                  ),
                ),
              )
            : null,
        )
      : null
  const table: ReactNode = facts.length
    ? h(
        "table",
        null,
        h(
          "thead",
          null,
          h(
            "tr",
            null,
            ["Prop", "Type", "Required", "Description"].map((label) =>
              h("th", { key: label }, label),
            ),
          ),
        ),
        h(
          "tbody",
          null,
          facts.map((prop) =>
            h(
              "tr",
              { key: prop.name },
              h("td", null, h("code", null, prop.name)),
              h("td", null, h("code", null, prop.type)),
              h("td", null, prop.required ? "Yes" : "No"),
              h("td", null, prop.description),
            ),
          ),
        ),
      )
    : null

  return h(
    "div",
    { className: "docs" },
    nav,
    h(
      "main",
      null,
      h("h1", null, current.title),
      current.description ? h("p", null, current.description) : null,
      editions,
      h(
        "ol",
        { "aria-label": "On this page" },
        pageOutline(current).map((item) =>
          h(
            "li",
            { key: item.anchor, "data-level": item.level },
            h("a", { href: `#${item.anchor}` }, item.text),
          ),
        ),
      ),
      table,
    ),
  )
}

export function renderPage(props: Parameters<typeof DocumentPage>[0]) {
  return renderToStaticMarkup(h(DocumentPage, props))
}
