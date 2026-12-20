import { portableOutlineList } from "./portable-document.js"
import { createElement, Fragment, type ComponentProps, type ReactNode } from "react"
import {
  editionParts,
  type EditionText,
  type Navigation as NavigationModel,
  type OutlineItem,
} from "@docs-sdk-dev/core"
import { type NavigationNode, type NavigationPlacement } from "@docs-sdk-dev/reader"
import { Outline, OutlineLink } from "./outline.js"
import {
  createNavigationBehavior,
  firstDirectoryRoute,
  navigationWindow,
  resolveNavigationState,
  visibleNavigationSiblings,
  type NavigationTreeInput,
} from "@docs-sdk-dev/web/navigation"
import { docsChrome } from "@docs-sdk-dev/web/theme"
import { DimensionSwitcher } from "./dimension-switcher.js"

export {
  createNavigationBehavior,
  createNavigationTreeModel,
  navigationWindow,
  resolveNavigationState,
  visibleNavigationSiblings,
  type NavigationTreeInput,
} from "@docs-sdk-dev/web/navigation"
export { DimensionSwitcher } from "./dimension-switcher.js"

export type DocsLink = (props: {
  href: string
  children: ReactNode
  "aria-label"?: string
  "aria-current"?: "page"
  hrefLang?: string
  rel?: string
}) => ReactNode
const anchor: DocsLink = (props) => createElement("a", props)

type NavigationOptions = {
  link?: DocsLink
  label?: string
  windowSize?: number
  icon?: (name: string) => ReactNode
}
type NavigationState = ReturnType<typeof createNavigationBehavior>
export type NavigationTreeProps = NavigationOptions & {
  mobile?: boolean
  menuLabel?: string
  mobileIntro?: ReactNode
  mobileAfter?: ReactNode
  desktopContent?: (children: ReactNode) => ReactNode
  mobileContent?: (children: ReactNode) => ReactNode
  desktopBefore?: ReactNode
  desktopAfter?: ReactNode
  inline?: boolean
  /** Render the top-level placements as named groups. */
  grouped?: boolean
  /** Link to inactive sections without rendering their descendants. */
  collapseInactive?: boolean
} & ({ sections: readonly NavigationNode[] } | NavigationTreeInput)

function sidebar(
  content: ReactNode,
  {
    label = "Documentation",
    mobile,
    menuLabel = "Menu",
    mobileIntro,
    mobileAfter,
    desktopContent = (children) => children,
    mobileContent = (children) => children,
    desktopBefore,
    desktopAfter,
    inline,
  }: NavigationTreeProps,
) {
  if (inline) return createElement("nav", { "aria-label": label }, content)
  return createElement(
    "nav",
    {
      className: "sidebar",
      "data-slot": "docs-sidebar",
      "data-docs-nav": mobile ? undefined : "sidebar",
      "aria-label": label,
    },
    mobile
      ? createElement(
          Fragment,
          null,
          createElement(
            "div",
            { className: "nav-desktop", "data-docs-nav": "sidebar" },
            desktopBefore,
            desktopContent(content),
          ),
          desktopAfter,
          createElement(
            "details",
            { className: "nav-mobile" },
            createElement(
              "summary",
              { role: "button" },
              createElement("span", { className: "visually-hidden" }, menuLabel),
            ),
            createElement(
              "div",
              { className: "drawer-content" },
              createElement(
                "div",
                { className: "nav-groups", "data-docs-nav": "mobile-sidebar" },
                mobileIntro,
                mobileContent(content),
              ),
              mobileAfter,
            ),
          ),
        )
      : content,
  )
}

export function NavigationTree(props: NavigationTreeProps): ReactNode {
  if (!("sections" in props)) {
    const state = resolveNavigationState(props)
    if (!state) return null
    const content = props.grouped
      ? createElement(
          Fragment,
          null,
          state.nodes.map((node) =>
            createElement(
              "div",
              { key: node.id, className: "nav-group", "data-docs-nav-key": node.id },
              node.children &&
                createElement("p", null, navigationIcon(node.icon, props.icon), node.title),
              renderPublishedNavigation({ ...state, nodes: node.children ?? [node] }, props),
            ),
          ),
        )
      : renderPublishedNavigation(state, props)
    return sidebar(content, props)
  }
  const { sections, link: Link = anchor, windowSize } = props
  const view = <T>(items: readonly T[], active: (item: T) => boolean) =>
    windowSize === undefined ? items : navigationWindow(items, active, windowSize)
  const gap = (index: number) =>
    createElement("li", { key: "gap-" + index, "aria-hidden": true }, "…")
  const list = (nodes: readonly NavigationNode[], grouped = false): ReactNode =>
    createElement(
      grouped ? "div" : "ul",
      grouped ? { className: "nav-groups" } : null,
      view(nodes, (node) => node.active).map((node, index) => {
        if (!node) return gap(index)
        const landing = props.grouped
          ? node.items.find((item) => item.entity === "document:" + node.scope + "/index")
          : undefined
        const items = landing ? node.items.filter((item) => item !== landing) : node.items
        const href =
          (props.collapseInactive ?? windowSize !== undefined) && !node.active
            ? (landing?.route ?? firstDirectoryRoute(node))
            : undefined
        if (href)
          return createElement(
            grouped ? "div" : "li",
            grouped
              ? {
                  key: node.scope,
                  className: "nav-group",
                  "data-docs-nav-key": node.scope,
                  "data-collapsed": "",
                }
              : { key: node.scope },
            createElement(
              grouped ? "p" : Fragment,
              null,
              createElement(Link, { href, children: node.label }),
            ),
          )
        return createElement(
          grouped ? "div" : "li",
          {
            key: node.scope,
            ...(grouped ? { className: "nav-group", "data-docs-nav-key": node.scope } : {}),
          },
          createElement(
            grouped || landing ? "p" : "span",
            null,
            landing
              ? createElement(Link, {
                  href: landing.route,
                  "aria-current": landing.current ? "page" : undefined,
                  ...{ "data-docs-group-link": "" },
                  children: node.label,
                })
              : node.label,
          ),
          !!items.length &&
            createElement(
              "ul",
              null,
              view(items, (item) => item.current).map((item, index) =>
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
  return sidebar(list(sections, props.grouped), props)
}

export function navigationIcon(name: string | undefined, icon?: (name: string) => ReactNode) {
  return name && icon
    ? createElement(
        "span",
        { "aria-hidden": true, "data-docs-navigation-icon": "" },
        icon(name),
        " ",
      )
    : null
}

function renderPublishedNavigation(
  state: NavigationState,
  { link: Link = anchor, windowSize, icon }: NavigationOptions,
) {
  const title = (node: NavigationPlacement) =>
    createElement(Fragment, null, navigationIcon(node.icon, icon), node.title)
  function content(node: NavigationPlacement) {
    if (node.kind === "separator")
      return node.title
        ? createElement("span", { "data-docs-nav-separator": "" }, title(node))
        : createElement("hr")
    if (node.children && node.collapsible === false)
      return createElement(
        "div",
        { className: "nav-folder" },
        createElement("span", { "data-docs-nav-fixed-label": "" }, title(node)),
        list(node.children),
      )
    if (node.children)
      return createElement(
        "details",
        {
          className: "nav-folder",
          open: state.isOpen(node) || undefined,
          "data-docs-nav-key": node.id,
          "data-docs-nav-active": state.isActive(node) ? "" : undefined,
        },
        createElement("summary", null, title(node)),
        list(node.children),
      )
    return (
      node.route &&
      createElement(Link, {
        href: node.route,
        "aria-current": state.current?.id === node.id ? "page" : undefined,
        children: title(node),
      })
    )
  }
  const list = (nodes: readonly NavigationPlacement[]): ReactNode =>
    createElement(
      "ul",
      { "data-docs-navigation-list": "" },
      visibleNavigationSiblings(state, nodes, windowSize).map((node, index) => {
        if (!node) return createElement("li", { key: "gap-" + index, "aria-hidden": true }, "…")
        const key = node.children || !node.route || Link !== anchor ? node.id : undefined
        return createElement("li", { key: node.id, "data-docs-nav-key": key }, content(node))
      }),
    )
  return list(state.nodes)
}

const outlineLink = ({ anchor, text, level, hidden }: OutlineItem) =>
  createElement(OutlineLink, { key: anchor, entry: { anchor, text, level, hidden } })
const outlineNav = (
  label: string,
  items: readonly OutlineItem[],
  rail: boolean,
  ...children: ReactNode[]
) => {
  const attributes = {
    "aria-label": label,
    "data-docs-outline-range": rail && items.length > 1 ? "" : undefined,
    // Document State reveals the list with its first visible heading.
    "data-docs-conditional-outline": "",
    hidden: items.length > 0 && items.every((item) => item.hidden),
  }
  return createElement(Outline.Root, attributes, ...children)
}

export function TableOfContents({
  items,
  label = "On this page",
  rail = false,
  supplement,
  actions,
}: {
  items: readonly OutlineItem[]
  label?: string
  rail?: boolean
  /** Supplemental content such as related links or source details, shown before the actions. */
  supplement?: ReactNode
  actions?: ReactNode
}) {
  if (!items.length && !actions && !supplement) return null
  const grouped = items.some((entry) => "group" in entry && entry.group)
  const heading =
    rail &&
    createElement(
      "p",
      null,
      createElement(
        "svg",
        { width: 16, height: 16, viewBox: "0 0 16 16", fill: "none", "aria-hidden": true },
        createElement("path", {
          d: "M2 4h12M2 8h8M2 12h4",
          stroke: "currentColor",
          strokeLinecap: "round",
        }),
      ),
      label,
    )
  const contents = grouped
    ? outlineNav(label, items, rail, heading, portableOutlineList(items))
    : rail
      ? outlineNav(label, items, rail, heading, items.map(outlineLink))
      : outlineNav(
          label,
          items,
          rail,
          createElement(
            "ul",
            null,
            items.map((item) =>
              createElement(
                "li",
                { key: item.anchor, "data-level": item.level },
                outlineLink(item),
              ),
            ),
          ),
        )
  return createElement(
    "aside",
    { className: "outline", "data-slot": "docs-outline" },
    items.length ? contents : null,
    supplement,
    actions && createElement("div", { className: "outline-actions" }, actions),
  )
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
    outlineNav(
      label,
      items,
      false,
      items.some((entry) => "group" in entry && entry.group)
        ? portableOutlineList(items)
        : items.map(outlineLink),
    ),
  )
}

function articleArrow(rel: "prev" | "next", pager = false) {
  return createElement(
    "svg",
    {
      "aria-hidden": true,
      className: pager ? "pager-arrow" : undefined,
      width: 16,
      height: 16,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 2,
      strokeLinecap: "round",
      strokeLinejoin: "round",
    },
    createElement("path", {
      d: rel === "prev" ? "M19 12H5m7 7-7-7 7-7" : "M5 12h14m-7-7 7 7-7 7",
    }),
  )
}

export function ArticleNeighbors({
  navigation,
  link: Link = anchor,
  previousLabel,
  nextLabel,
}: Parameters<typeof AdjacentPages>[0]) {
  const { previous, next } = navigation
  if (!previous?.route && !next?.route) return null
  return createElement(
    "div",
    { className: "article-neighbors", "data-docs-article-title-navigation": "" },
    (
      [
        ["prev", previous, previousLabel],
        ["next", next, nextLabel],
      ] as const
    ).map(
      ([rel, item, label]) =>
        item?.route &&
        createElement(Link, {
          key: rel,
          rel,
          href: item.route,
          "aria-label": label + " · " + item.title,
          children: articleArrow(rel),
        }),
    ),
  )
}

export function AdjacentPages({
  navigation,
  link: Link = anchor,
  label = "Adjacent pages",
  islands,
  previousLabel = "Previous",
  nextLabel = "Next",
}: {
  navigation:
    Pick<NavigationModel, "previous" | "next"> | Pick<NavigationState, "previous" | "next">
  link?: DocsLink
  label?: string
  previousLabel?: string
  nextLabel?: string
  islands?: boolean
}): ReactNode {
  const { previous, next } = navigation
  if (!previous?.route && !next?.route) return null
  const title = (direction: string, text: string, rel: "prev" | "next") => {
    const caption = createElement(
      Fragment,
      null,
      createElement("span", null, direction),
      createElement("span", { className: "pager-title" }, text),
    )
    return islands
      ? createElement(
          Fragment,
          null,
          articleArrow(rel, true),
          createElement("div", { className: "pager-caption" }, caption),
        )
      : caption
  }
  return createElement(
    "nav",
    { "aria-label": label, className: "page-nav " + docsChrome.pagination.className },
    previous?.route &&
      createElement(Link, {
        href: previous.route,
        rel: "prev",
        children: title(previousLabel, previous.title, "prev"),
      }),
    next?.route &&
      createElement(Link, {
        href: next.route,
        rel: "next",
        children: title(nextLabel, next.title, "next"),
      }),
  )
}

function BreadcrumbTrail({
  label = "Breadcrumb",
  link: Link = anchor,
  ...input
}: NavigationTreeInput & Pick<NavigationOptions, "label" | "link">) {
  const state = resolveNavigationState(input)
  if (!state?.breadcrumbs.length) return null
  return createElement(
    "nav",
    { "aria-label": label, "data-docs-breadcrumb": "" },
    createElement(
      "ol",
      null,
      state.breadcrumbs.map((node) =>
        createElement(
          "li",
          { key: node.id },
          node.route
            ? createElement(Link, {
                href: node.route,
                "aria-current": node === state.current ? "page" : undefined,
                children: node.title,
              })
            : createElement("span", null, node.title),
        ),
      ),
    ),
  )
}

function NavigationPagination({
  label = "Adjacent pages",
  link: Link = anchor,
  ...input
}: NavigationTreeInput & Pick<NavigationOptions, "label" | "link">) {
  const state = resolveNavigationState(input)
  if (!state?.previous && !state?.next) return null
  return createElement(
    "nav",
    { "aria-label": label, className: "pager", "data-docs-pagination": "" },
    state.previous?.route &&
      createElement(Link, {
        href: state.previous.route,
        rel: "prev",
        children: state.previous.title,
      }),
    state.next?.route &&
      createElement(Link, { href: state.next.route, rel: "next", children: state.next.title }),
  )
}

function PreviousPage(props: ComponentProps<"a">) {
  return createElement("a", { ...props, rel: "prev" })
}
function NextPage(props: ComponentProps<"a">) {
  return createElement("a", { ...props, rel: "next" })
}

export const Breadcrumb = Object.assign(BreadcrumbTrail, {
  Root: "nav",
  List: "ol",
  Item: "li",
  Link: "a",
  Label: "span",
} as const)
export const Pagination = Object.assign(NavigationPagination, {
  Root: "nav",
  Previous: PreviousPage,
  Next: NextPage,
} as const)

export const Navigation = {
  Root: "nav",
  Tree: NavigationTree,
  Node: "li",
  Group: "details",
  Trigger: "summary",
  Icon: "span",
  Label: "span",
  Item: "a",
  Children: "ul",
  Indicator: "span",
  Breadcrumb,
  Pagination,
} as const

export function EditionNavigation({
  editions,
  switchers,
  text,
  link: Link = anchor,
}: {
  editions: NavigationModel["editions"]
  switchers?: NavigationModel["switchers"]
  text?: EditionText
  link?: DocsLink
}): ReactNode {
  if (switchers?.length) {
    const parts = editionParts(
      {
        dimensions: switchers,
        editions: editions.map((edition) => ({
          document: { route: edition.route, title: edition.title },
          dimensions: edition.dimensions,
          current: edition.current,
        })),
      },
      text,
    )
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
                createElement(DimensionSwitcher.Option, { part: choice, link: Link }),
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
                createElement(
                  "li",
                  { key: item.attrs.href },
                  createElement(DimensionSwitcher.Option, { part: item, link: Link }),
                ),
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
