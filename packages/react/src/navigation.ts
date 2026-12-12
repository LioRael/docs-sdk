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
  /** Render the top-level placements as named groups. */
  grouped?: boolean
} & ({ sections: readonly NavigationNode[] } | NavigationTreeInput)

function sidebar(
  content: ReactNode,
  { label = "Documentation", mobile, menuLabel = "Menu", mobileIntro }: NavigationTreeProps,
) {
  return createElement(
    "nav",
    {
      className: "sidebar",
      "data-slot": "docs-sidebar",
      "data-docs-nav": "sidebar",
      "aria-label": label,
    },
    mobile
      ? createElement(
          Fragment,
          null,
          createElement("div", { className: "nav-desktop" }, content),
          createElement(
            "details",
            { className: "nav-mobile" },
            createElement(
              "summary",
              null,
              createElement("span", { className: "visually-hidden" }, menuLabel),
            ),
            createElement(
              "div",
              { className: "drawer-content" },
              createElement("div", { className: "nav-groups" }, mobileIntro, content),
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
          "div",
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
  return sidebar(list(sections), props)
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
const outlineNav = (label: string, items: readonly OutlineItem[], ...children: ReactNode[]) => {
  const attributes = {
    "aria-label": label,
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
  actions,
}: {
  items: readonly OutlineItem[]
  label?: string
  rail?: boolean
  actions?: ReactNode
}) {
  if (!items.length && !actions) return null
  const grouped = items.some((entry) => "group" in entry && entry.group)
  const contents = grouped
    ? outlineNav(label, items, rail && createElement("p", null, label), portableOutlineList(items))
    : rail
      ? outlineNav(label, items, createElement("p", null, label), items.map(outlineLink))
      : outlineNav(
          label,
          items,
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
      items.some((entry) => "group" in entry && entry.group)
        ? portableOutlineList(items)
        : items.map(outlineLink),
    ),
  )
}

export function AdjacentPages({
  navigation,
  link: Link = anchor,
  label = "Adjacent pages",
  previousLabel = "Previous",
  nextLabel = "Next",
}: {
  navigation:
    Pick<NavigationModel, "previous" | "next"> | Pick<NavigationState, "previous" | "next">
  link?: DocsLink
  label?: string
  previousLabel?: string
  nextLabel?: string
}): ReactNode {
  const { previous, next } = navigation
  if (!previous?.route && !next?.route) return null
  const title = (direction: string, text: string) =>
    createElement(
      Fragment,
      null,
      createElement("span", null, direction),
      createElement("span", { className: "pager-title" }, text),
    )
  return createElement(
    "nav",
    { "aria-label": label, className: "page-nav " + docsChrome.pagination.className },
    previous?.route &&
      createElement(Link, {
        href: previous.route,
        rel: "prev",
        children: title(previousLabel, previous.title),
      }),
    next?.route &&
      createElement(Link, {
        href: next.route,
        rel: "next",
        children: title(nextLabel, next.title),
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
