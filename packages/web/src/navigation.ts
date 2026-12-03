import type { TreeItemData } from "@ui-sdk/core/tree"
import {
  navigationPath,
  type Navigation,
  type NavigationNode,
  type PublishedNavigation,
  type NavigationPlacement,
} from "@docs-sdk-dev/core/reader"
import { isPrimaryNavigation } from "./anchor-navigation.js"

export function firstDirectoryRoute(node: NavigationNode): string | undefined {
  if (node.items[0]) return node.items[0].route
  for (const child of node.children) {
    const route = firstDirectoryRoute(child)
    if (route) return route
  }
}

/** A host supplies the current document and, optionally, a placement retained by its router. */
export function createNavigationBehavior(
  view: PublishedNavigation,
  documentKey: string,
  placement?: string,
) {
  const path = navigationPath(view, documentKey, placement)
  const active = new Set(path.breadcrumbs.map((node) => node.id))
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
    return nodes.every((node) => reachable!.has(node.id))
  }
  return {
    ...path,
    canWindow,
    nodes: view.nodes,
    expanded: path.breadcrumbs.filter((node) => node.children).map((node) => node.id),
    isActive: (node: NavigationPlacement) => active.has(node.id),
  }
}

export function visibleNavigationSiblings<T extends NavigationPlacement>(
  state: ReturnType<typeof createNavigationBehavior>,
  nodes: readonly T[],
  size?: number,
): readonly (T | null)[] {
  return size !== undefined && nodes.length > size && state.canWindow(nodes)
    ? navigationWindow(nodes, state.isActive, size)
    : nodes
}

export type NavigationTreeInput =
  | { state: ReturnType<typeof createNavigationBehavior> }
  | { view: PublishedNavigation; documentKey: string; placement?: string }
  | { navigation: Pick<Navigation, "views">; name: string; documentKey: string; placement?: string }

export function resolveNavigationState(input: NavigationTreeInput) {
  if ("state" in input) return input.state
  const view = "view" in input ? input.view : namedNavigationView(input.navigation, input.name)
  return view && createNavigationBehavior(view, input.documentKey, input.placement)
}

export function namedNavigationView(navigation: Pick<Navigation, "views">, name: string) {
  if (navigation.views && Object.hasOwn(navigation.views, name)) return navigation.views[name]
}

export function createNavigationTreeModel(input: NavigationTreeInput) {
  const state = resolveNavigationState(input)
  const routes = new Map<string, string>()
  function item(node: NavigationPlacement): TreeItemData {
    if (node.route) routes.set(node.id, node.route)
    return {
      value: node.id,
      label: node.title,
      href: node.route,
      children: node.children?.map(item),
    }
  }
  return {
    items: state?.nodes.map(item) ?? [],
    current: state?.current?.id,
    expanded: state?.expanded ?? [],
    route: (placement: string) => routes.get(placement),
    activate(
      placement: string,
      event: Event | undefined,
      navigate?: (route: string, placement: string) => void,
    ) {
      const route = routes.get(placement)
      if (!navigate || !route || (event && !isPrimaryNavigation(event))) return
      event?.preventDefault()
      navigate(route, placement)
    },
  }
}

/** A window keeps the first and last siblings and the links into adjacent windows reachable without JavaScript. */
export function navigationWindow<T>(
  items: readonly T[],
  active: (item: T) => boolean,
  size = 20,
): readonly (T | null)[] {
  if (!Number.isInteger(size) || size < 1 || items.length <= size) return items
  const position = Math.max(0, items.findIndex(active))
  const start = position - (position % size)
  const end = Math.min(start + size, items.length)
  const selected = new Set([
    0,
    Math.max(0, start - 1),
    Math.min(end, items.length - 1),
    items.length - 1,
  ])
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
