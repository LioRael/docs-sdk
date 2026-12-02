import { dynamic } from "@solidjs/web"
import { navigationPath, type PublishedNavigation, type NavigationPlacement } from "@docs-sdk-dev/core/reader"

/** A host supplies the current document and, optionally, a placement retained by its router. */
export function createNavigationBehavior(view: PublishedNavigation, documentKey: string, placement?: string) {
  const path = navigationPath(view, documentKey, placement)
  const active = new Set(path.breadcrumbs.map(node => node.id))
  return { ...path, nodes: view.nodes, expanded: path.breadcrumbs.filter(node => node.children).map(node => node.id),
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

/** A native disclosure keeps every published link reachable without client JavaScript. */
export function NavigationTree(props: { state: State }) {
  function list(nodes: NavigationPlacement[]): ReturnType<typeof List> {
    return List({ get children() { return nodes.map(node => Item({
      "data-docs-nav-key": node.id, get children() {
        if (node.children) return Group({ open: props.state.isActive(node) || undefined, get children() {
          return [Trigger({ children: node.title }), list(node.children!)]
        } })
        return Link({ href: node.route, "aria-current": props.state.current?.id === node.id ? "page" : undefined, children: node.title })
      },
    })) } })
  }
  return list(props.state.nodes)
}
export const Navigation = { Root, Tree: NavigationTree, Node: Item, Group, Trigger, Label, Item: Link, Children: List }
