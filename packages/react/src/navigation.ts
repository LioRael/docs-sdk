import { createElement, type ReactNode } from "react"
import type { NavigationNode, OutlineItem } from "@docs-sdk-dev/core/reader"

export type DocsLink = (props: { href: string; children: ReactNode; "aria-current"?: "page" }) => ReactNode
const anchor: DocsLink = props => createElement("a", props)

export function NavigationTree({ sections, link: Link = anchor, label = "Documentation" }: {
  sections: readonly NavigationNode[]; link?: DocsLink; label?: string
}) {
  const list = (nodes: readonly NavigationNode[]): ReactNode => createElement("ul", null, nodes.map(node =>
    createElement("li", { key: node.scope },
      createElement("span", null, node.label),
      !!node.items.length && createElement("ul", null, node.items.map(item =>
        createElement("li", { key: item.entity }, createElement(Link, { href: item.route,
          "aria-current": item.current ? "page" : undefined, children: item.title })))),
      !!node.children.length && list(node.children))))
  return createElement("nav", { className: "sidebar", "data-slot": "docs-sidebar", "aria-label": label }, list(sections))
}

export function TableOfContents({ items, label = "On this page" }: { items: readonly OutlineItem[]; label?: string }) {
  if (!items.length) return null
  return createElement("aside", { className: "outline", "data-slot": "docs-outline" },
    createElement("nav", { "aria-label": label, "data-docs-toc": "" },
      createElement("ul", null, items.map(item => createElement("li", { key: item.anchor, "data-level": item.level },
        createElement("a", { href: "#" + encodeURIComponent(item.anchor) }, item.text))))))
}

export function AdjacentPages({ navigation, link: Link = anchor }: {
  navigation: Pick<import("@docs-sdk-dev/core/reader").Navigation, "previous" | "next">
  link?: DocsLink
}): ReactNode {
  const { previous, next } = navigation
  if (!previous && !next) return null
  return createElement("nav", { "aria-label": "Adjacent pages", className: "page-nav" },
    previous && createElement(Link, { href: previous.route, children: previous.title }),
    next && createElement(Link, { href: next.route, children: next.title }))
}

export function EditionNavigation({ editions, link: Link = anchor }: {
  editions: import("@docs-sdk-dev/core/reader").Navigation["editions"]
  link?: DocsLink
}): ReactNode {
  if (!editions.length) return null
  return createElement("nav", { "aria-label": "Editions", className: "editions" },
    createElement("ul", null, editions.map(edition => createElement("li", { key: edition.route },
      createElement(Link, { href: edition.route, children: edition.label, "aria-current": edition.current ? "page" : undefined })))))
}
