import type { NavigationPlacement, PublishedNavigation } from "@docs-sdk-dev/reader"
import { createNavigationBehavior } from "@docs-sdk-dev/web/navigation"

function productNodes(view: PublishedNavigation) {
  return view.nodes.filter((node) => node.kind === "product" && entryRoute(node))
}

function entryRoute(node: NavigationPlacement): string | undefined {
  if (node.document && node.route) return node.route
  for (const child of node.children ?? []) {
    const route = entryRoute(child)
    if (route) return route
  }
}

export function productNavigation(view: PublishedNavigation, documentKey: string) {
  const nodes = productNodes(view)
  if (!nodes.length) return
  const state = createNavigationBehavior({ ...view, nodes }, documentKey)
  const product = nodes.find(state.isActive) ?? nodes[0]!
  const sections = (product.children ?? []).filter(
    (node) => node.kind === "section" && entryRoute(node),
  )
  const section = sections.find(state.isActive) ?? sections[0]
  const groups = section?.children ?? []
  const local = createNavigationBehavior({ ...view, nodes: groups }, documentKey)
  const destinations = (items: NavigationPlacement[]) =>
    items.map((node) => ({ ...node, route: entryRoute(node)! }))
  const firstWord = product.title.split(" ")[0]!
  const prefix =
    nodes.every((node) => node.title.startsWith(firstWord + " ")) && nodes.length > 1
      ? firstWord
      : undefined
  return {
    prefix,
    product,
    products: destinations(nodes),
    section,
    sections: destinations(sections),
    state: local,
    breadcrumbs: state.breadcrumbs.slice(0, -1).map((node) => ({
      scope: node.id,
      label: node.title,
      route: node.kind === "product" || node.kind === "section" ? entryRoute(node) : node.route,
    })),
  }
}
