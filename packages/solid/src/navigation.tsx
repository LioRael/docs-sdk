import { dynamic, type JSX } from "@solidjs/web"
import type { NavigationPlacement } from "@docs-sdk-dev/reader"
import { createNavigationBehavior, visibleNavigationSiblings } from "@docs-sdk-dev/web/navigation"
export {
  createNavigationBehavior,
  createNavigationTreeModel,
  navigationWindow,
  resolveNavigationState,
  visibleNavigationSiblings,
  type NavigationTreeInput,
} from "@docs-sdk-dev/web/navigation"

const List = dynamic(() => "ul" as const)
const Item = dynamic(() => "li" as const)
const Group = dynamic(() => "details" as const)
const Trigger = dynamic(() => "summary" as const)
const Label = dynamic(() => "span" as const)
const Link = dynamic(() => "a" as const)
const Root = dynamic(() => "nav" as const)
const Frame = dynamic(() => "div" as const)
const Rule = dynamic(() => "hr" as const)

type State = ReturnType<typeof createNavigationBehavior>

/** A native disclosure keeps navigation working without client JavaScript. */
export function NavigationTree(props: {
  state: State
  windowSize?: number
  icon?: (name: string) => JSX.Element
}) {
  function title(node: NavigationPlacement) {
    return [node.icon && props.icon && navigationIcon(node.icon, props.icon), node.title]
  }
  function list(nodes: NavigationPlacement[]): ReturnType<typeof List> {
    const visible = visibleNavigationSiblings(props.state, nodes, props.windowSize)
    return List({
      "data-docs-navigation-list": "",
      get children() {
        return visible.map((node) => {
          if (!node) return Item({ "aria-hidden": "true", children: "…" })
          return Item({
            "data-docs-nav-key": node.children || !node.route ? node.id : undefined,
            get children() {
              if (node.kind === "separator")
                return node.title
                  ? Label({ "data-docs-nav-separator": "", children: title(node) })
                  : Rule({})
              if (node.children && node.collapsible === false)
                return Frame({
                  class: "nav-folder",
                  get children() {
                    return [
                      Label({ "data-docs-nav-fixed-label": "", children: title(node) }),
                      list(node.children!),
                    ]
                  },
                })
              if (node.children)
                return Group({
                  class: "nav-folder",
                  "data-docs-nav-key": node.id,
                  "data-docs-nav-active": props.state.isActive(node) ? "" : undefined,
                  open: props.state.isOpen(node) || undefined,
                  get children() {
                    return [Trigger({ children: title(node) }), list(node.children!)]
                  },
                })
              return Link({
                href: node.route,
                "aria-current": props.state.current?.id === node.id ? "page" : undefined,
                children: title(node),
              })
            },
          })
        })
      },
    })
  }
  return <>{list(props.state.nodes)}</>
}

export function navigationIcon(name: string | undefined, icon?: (name: string) => JSX.Element) {
  return name && icon
    ? Label({ "aria-hidden": "true", "data-docs-navigation-icon": "", children: [icon(name), " "] })
    : undefined
}

function BreadcrumbTrail(props: { state: State; label: string }) {
  const Ordered = dynamic(() => "ol" as const)
  return Root({
    "data-docs-breadcrumb": "",
    get "aria-label"() {
      return props.label
    },
    get children() {
      return Ordered({
        get children() {
          return props.state.breadcrumbs.map((node) =>
            Item({
              get children() {
                return node.route
                  ? Link({
                      href: node.route,
                      "aria-current": node === props.state.current ? "page" : undefined,
                      children: node.title,
                    })
                  : Label({ children: node.title })
              },
            }),
          )
        },
      })
    },
  })
}

function AdjacentPages(props: { state: State; label: string }) {
  return Root({
    class: "pager",
    "data-docs-pagination": "",
    get "aria-label"() {
      return props.label
    },
    get children() {
      return (
        [
          ["prev", props.state.previous],
          ["next", props.state.next],
        ] as const
      ).map(
        ([direction, item]) =>
          item && Link({ href: item.route, rel: direction, children: item.title }),
      )
    },
  })
}

export const Breadcrumb = Object.assign(BreadcrumbTrail, {
  Root,
  List: dynamic(() => "ol" as const),
  Item,
  Link,
  Label,
})

function pageLink(direction: "prev" | "next") {
  return (props: {
    href: string
    class?: string
    "data-docs-prefetch"?: string
    children: JSX.Element
  }) =>
    Link({
      rel: direction,
      get href() {
        return props.href
      },
      get class() {
        return props.class
      },
      get "data-docs-prefetch"() {
        return props["data-docs-prefetch"]
      },
      get children() {
        return props.children
      },
    })
}
export const Pagination = Object.assign(AdjacentPages, {
  Root,
  Previous: pageLink("prev"),
  Next: pageLink("next"),
})
export const Navigation = {
  Root,
  Tree: NavigationTree,
  Node: Item,
  Group,
  Trigger,
  Icon: Label,
  Label,
  Item: Link,
  Children: List,
  Indicator: Label,
  Breadcrumb,
  Pagination,
}
