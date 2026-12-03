import { createElement, type ReactNode } from "react"
import {
  editionParts,
  type EditionPart,
  type EditionText,
  type Navigation,
  type NavigationNode,
  type NavigationPlacement,
  type OutlineItem,
  type PublishedNavigation,
} from "@docs-sdk-dev/core/reader"
import { anchorHref } from "@docs-sdk-dev/web/anchor-navigation"
import {
  createNavigationBehavior,
  firstDirectoryRoute,
  navigationWindow,
  visibleNavigationSiblings,
} from "@docs-sdk-dev/web/navigation"

export type DocsLink = (props: {
  href: string
  children: ReactNode
  "aria-current"?: "page"
  hrefLang?: string
  rel?: "prev" | "next"
}) => ReactNode
const anchor: DocsLink = (props) => createElement("a", props)

type NavigationTreeProps = { link?: DocsLink; label?: string; windowSize?: number } & (
  | { sections: readonly NavigationNode[] }
  | { view: PublishedNavigation; documentKey: string; placement?: string }
)

export function NavigationTree(props: NavigationTreeProps): ReactNode {
  if ("view" in props) return renderPublishedNavigation(props)
  const { sections, link: Link = anchor, label = "Documentation", windowSize } = props
  const view = <T>(items: readonly T[], active: (item: T) => boolean) =>
    windowSize === undefined ? items : navigationWindow(items, active, windowSize)
  const gap = (index: number) =>
    createElement("li", { key: "gap-" + index, "aria-hidden": true }, "…")
  const list = (nodes: readonly NavigationNode[]): ReactNode =>
    createElement(
      "ul",
      null,
      view(nodes, (node) => node.active).map((node, index) => {
        if (!node) return gap(index)
        const href =
          windowSize !== undefined && !node.active ? firstDirectoryRoute(node) : undefined
        if (href)
          return createElement(
            "li",
            { key: node.scope },
            createElement(Link, { href, children: node.label }),
          )
        return createElement(
          "li",
          { key: node.scope },
          createElement("span", null, node.label),
          !!node.items.length &&
            createElement(
              "ul",
              null,
              view(node.items, (item) => item.current).map((item, index) =>
                item
                  ? createElement(
                      "li",
                      { key: item.entity },
                      createElement(Link, {
                        href: item.route,
                        "aria-current": item.current ? "page" : undefined,
                        children: item.title,
                      }),
                    )
                  : gap(index),
              ),
            ),
          !!node.children.length && list(node.children),
        )
      }),
    )
  return createElement(
    "nav",
    { className: "sidebar", "data-slot": "docs-sidebar", "aria-label": label },
    list(sections),
  )
}

function renderPublishedNavigation({
  view,
  documentKey,
  placement,
  link: Link = anchor,
  label = "Documentation",
  windowSize,
}: Extract<NavigationTreeProps, { view: PublishedNavigation }>) {
  const state = createNavigationBehavior(view, documentKey, placement)
  const list = (nodes: readonly NavigationPlacement[]): ReactNode =>
    createElement(
      "ul",
      { "data-docs-navigation-list": "" },
      visibleNavigationSiblings(state, nodes, windowSize).map((node, index) => {
        if (!node) return createElement("li", { key: "gap-" + index, "aria-hidden": true }, "…")
        const active = state.isActive(node)
        return createElement(
          "li",
          { key: node.id, "data-docs-nav-key": node.id },
          node.children
            ? createElement(
                "details",
                {
                  className: "nav-folder",
                  open: active || undefined,
                  "data-docs-nav-key": node.id,
                  "data-docs-nav-active": active ? "" : undefined,
                },
                createElement("summary", null, node.title),
                list(node.children),
              )
            : node.route &&
                createElement(Link, {
                  href: node.route,
                  "aria-current": state.current?.id === node.id ? "page" : undefined,
                  children: node.title,
                }),
        )
      }),
    )
  return createElement(
    "nav",
    { className: "sidebar", "data-slot": "docs-sidebar", "aria-label": label },
    list(state.nodes),
  )
}

const outlineLink = ({ anchor, text, level }: OutlineItem) =>
  createElement("a", { key: anchor, href: anchorHref(anchor), "data-level": level }, text)
const outlineNav = (label: string, ...children: ReactNode[]) =>
  createElement("nav", { "aria-label": label, "data-docs-toc": "" }, ...children)

export function TableOfContents({
  items,
  label = "On this page",
  rail = false,
}: {
  items: readonly OutlineItem[]
  label?: string
  rail?: boolean
}) {
  if (!items.length) return null
  const contents = rail
    ? outlineNav(label, createElement("p", null, label), items.map(outlineLink))
    : outlineNav(
        label,
        createElement(
          "ul",
          null,
          items.map((item) =>
            createElement("li", { key: item.anchor, "data-level": item.level }, outlineLink(item)),
          ),
        ),
      )
  return createElement("aside", { className: "outline", "data-slot": "docs-outline" }, contents)
}

export function MobileTableOfContents({
  items,
  label = "On this page",
}: {
  items: readonly OutlineItem[]
  label?: string
}): ReactNode {
  if (!items.length) return null
  return createElement(
    "details",
    { className: "ui-mobile-outline" },
    createElement("summary", null, label),
    outlineNav(label, items.map(outlineLink)),
  )
}

export function AdjacentPages({
  navigation,
  link: Link = anchor,
}: {
  navigation: Pick<import("@docs-sdk-dev/core/reader").Navigation, "previous" | "next">
  link?: DocsLink
}): ReactNode {
  const { previous, next } = navigation
  if (!previous && !next) return null
  return createElement(
    "nav",
    { "aria-label": "Adjacent pages", className: "page-nav" },
    previous &&
      createElement(Link, { href: previous.route, rel: "prev", children: previous.title }),
    next && createElement(Link, { href: next.route, rel: "next", children: next.title }),
  )
}

export function EditionNavigation({
  editions,
  switchers,
  text,
  link: Link = anchor,
}: {
  editions: Navigation["editions"]
  switchers?: Navigation["switchers"]
  text?: EditionText
  link?: DocsLink
}): ReactNode {
  if (switchers?.length) {
    const parts = editionParts(
      {
        dimensions: switchers,
        editions: editions.map((edition) => ({
          document: { route: edition.route },
          dimensions: edition.dimensions,
          current: edition.current,
        })),
      },
      text,
    )
    const part = ({ element, attrs, text }: EditionPart) => {
      const { hreflang, href, ...rest } = attrs
      return element === "a" && href !== undefined
        ? createElement(Link, {
            ...rest,
            href,
            hrefLang: hreflang,
            children: text,
            "aria-current": attrs["aria-current"] === "page" ? "page" : undefined,
          })
        : createElement("span", rest, text)
    }
    return createElement(
      "div",
      parts.root,
      parts.dimensions.map((dimension, dimensionIndex) =>
        createElement(
          "nav",
          { ...dimension.attrs, key: dimension.attrs["data-dimension"] },
          createElement("span", null, dimension.label),
          createElement(
            "ul",
            null,
            dimension.choices.map((choice, index) =>
              createElement(
                "li",
                { key: switchers[dimensionIndex]!.choices[index]!.value },
                part(choice),
              ),
            ),
          ),
        ),
      ),
      parts.list &&
        createElement(
          "details",
          parts.list.attrs,
          createElement("summary", null, parts.list.summary),
          createElement(
            "nav",
            { "aria-label": parts.list.summary },
            createElement(
              "ul",
              null,
              parts.list.items.map((item) =>
                createElement("li", { key: item.attrs.href }, part(item)),
              ),
            ),
          ),
        ),
    )
  }
  if (!editions.length) return null
  return createElement(
    "nav",
    { "aria-label": "Editions", className: "editions" },
    createElement(
      "ul",
      null,
      editions.map((edition) =>
        createElement(
          "li",
          { key: edition.route },
          createElement(Link, {
            href: edition.route,
            children: edition.label,
            "aria-current": edition.current ? "page" : undefined,
          }),
        ),
      ),
    ),
  )
}
