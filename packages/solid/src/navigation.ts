import { dynamic, type JSX } from "@solidjs/web"
import { navigationPath, type PublishedNavigation, type NavigationPlacement } from "@docs-sdk-dev/core/reader"

/** A host supplies the current document and, optionally, a placement retained by its router. */
export function createNavigationBehavior(view: PublishedNavigation, documentKey: string, placement?: string) {
  const path = navigationPath(view, documentKey, placement)
  const active = new Set(path.breadcrumbs.map(node => node.id))
  // A canonical route opens its first placement. Preserve every sibling when a window could hide a link
  // that cannot become current, such as an external URL or a repeated placement.
  let reachable: Set<string> | undefined
  function canWindow(nodes: readonly NavigationPlacement[]) {
    if (!reachable) {
      const seen = new Set<string>()
      reachable = new Set()
      const visit = (node: NavigationPlacement): boolean => {
        const first = !!node.document && !seen.has(node.document)
        if (node.document) seen.add(node.document)
        let enters = first
        for (const child of node.children ?? []) if (visit(child)) enters = true
        if (enters) reachable!.add(node.id)
        return enters
      }
      for (const node of view.nodes) visit(node)
    }
    return nodes.every(node => reachable!.has(node.id))
  }
  return { ...path, canWindow, nodes: view.nodes, expanded: path.breadcrumbs.filter(node => node.children).map(node => node.id),
    isActive: (node: NavigationPlacement) => active.has(node.id) }
}

const List = dynamic(() => "ul" as const)
const Item = dynamic(() => "li" as const)
const Group = dynamic(() => "details" as const)
const Trigger = dynamic(() => "summary" as const)
const Label = dynamic(() => "span" as const)
const Link = dynamic(() => "a" as const)
const Root = dynamic(() => "nav" as const)

type State = ReturnType<typeof createNavigationBehavior>

/** A window keeps the first and last siblings and the links into adjacent windows reachable without JavaScript. */
export function navigationWindow<T>(items: readonly T[], active: (item: T) => boolean, size = 20): readonly (T | null)[] {
  if (!Number.isInteger(size) || size < 1 || items.length <= size) return items
  const position = Math.max(0, items.findIndex(active))
  const start = position - position % size
  const end = Math.min(start + size, items.length)
  const selected = new Set([0, Math.max(0, start - 1), Math.min(end, items.length - 1), items.length - 1])
  for (let index = start; index < end; index++) selected.add(index)
  const window: (T | null)[] = []
  let previous = -1
  for (const index of [...selected].sort((a, b) => a - b)) {
    if (index > previous + 1) window.push(null)
    window.push(items[index]!)
    previous = index
  }
  return window
}

/** A native disclosure keeps navigation working without client JavaScript. */
export function NavigationTree(props: { state: State; windowSize?: number }) {
  function list(nodes: NavigationPlacement[]): ReturnType<typeof List> {
    const visible = props.windowSize && nodes.length > props.windowSize && props.state.canWindow(nodes) ? navigationWindow(nodes, props.state.isActive, props.windowSize) : nodes
    return List({ "data-docs-navigation-list": "", get children() { return visible.map(node => {
      if (!node) return Item({ "aria-hidden": "true", children: "…" })
      return Item({ "data-docs-nav-key": node.id, get children() {
        if (node.children) return Group({ class: "nav-folder", "data-docs-nav-key": node.id,
          "data-docs-nav-active": props.state.isActive(node) ? "" : undefined, open: props.state.isActive(node) || undefined,
          get children() { return [Trigger({ children: node.title }), list(node.children!)] },
        })
        return Link({ href: node.route, "aria-current": props.state.current?.id === node.id ? "page" : undefined, children: node.title })
      } })
    }) } })
  }
  return list(props.state.nodes)
}

function BreadcrumbTrail(props: { state: State; label: string }) {
  const Ordered = dynamic(() => "ol" as const)
  return Root({ get "aria-label"() { return props.label }, get children() {
    return Ordered({ get children() { return props.state.breadcrumbs.map(node => Item({ get children() {
      return node.route ? Link({ href: node.route, "aria-current": node === props.state.current ? "page" : undefined, children: node.title })
        : Label({ children: node.title })
    } })) } })
  } })
}

function AdjacentPages(props: { state: State; label: string }) {
  return Root({ get "aria-label"() { return props.label }, get children() {
    return ([["prev", props.state.previous], ["next", props.state.next]] as const).map(([direction, item]) =>
      item && Link({ href: item.route, rel: direction, children: item.title }))
  } })
}

export const Breadcrumb = Object.assign(BreadcrumbTrail, { Root, List: dynamic(() => "ol" as const), Item, Link, Label })

function pageLink(direction: "prev" | "next") {
  return (props: { href: string; class?: string; children: JSX.Element }) => Link({
    rel: direction, get href() { return props.href }, get class() { return props.class }, get children() { return props.children },
  })
}
export const Pagination = Object.assign(AdjacentPages, { Root, Previous: pageLink("prev"), Next: pageLink("next") })
export const Navigation = { Root, Tree: NavigationTree, Node: Item, Group, Trigger, Icon: Label, Label, Item: Link, Children: List, Indicator: Label, Breadcrumb, Pagination }
