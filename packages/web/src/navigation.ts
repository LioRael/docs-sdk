import type { ChromeItem } from "@docs-sdk-dev/core/theme"
import type { TreeItemData } from "@ui-sdk/core/tree"
import {
  navigationPath,
  type NavigationNode,
  type PublishedNavigation,
  type NavigationPlacement,
} from "@docs-sdk-dev/reader"
import { type Navigation } from "@docs-sdk-dev/core"
import { isPrimaryNavigation } from "./anchor-navigation.js"

export { navigationPresentation } from "@docs-sdk-dev/reader"

export function firstDirectoryRoute(node: NavigationNode): string | undefined {
  if (node.items[0]) return node.items[0].route
  for (const child of node.children) {
    const route = firstDirectoryRoute(child)
    if (route) return route
  }
}

/** Project a branch of the current reading without changing its placement identity. */
export function navigationLevel(view: PublishedNavigation, documentKey: string, depth = 0) {
  const state = createNavigationBehavior(view, documentKey)
  const nodes = depth === 0 ? view.nodes : (state.breadcrumbs[depth - 1]?.children ?? [])
  return depth === 0 ? state : { ...state, nodes }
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
  const isOpen = (node: NavigationPlacement) =>
    node.collapsible === false || node.defaultOpen === true || active.has(node.id)
  return {
    ...path,
    canWindow,
    isOpen,
    nodes: view.nodes,
    get expanded() {
      const expanded: string[] = []
      function collectExpanded(nodes: readonly NavigationPlacement[]) {
        for (const node of nodes) {
          if (!node.children) continue
          if (isOpen(node)) expanded.push(node.id)
          collectExpanded(node.children)
        }
      }
      collectExpanded(view.nodes)
      return expanded
    },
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

/** Select a named sidebar or the directory view already prepared for this reading. */
export function documentSidebar(
  navigation: Pick<Navigation, "views" | "automaticSidebar">,
  sidebar: string | false,
) {
  if (sidebar === false) return
  return (
    namedNavigationView(navigation, sidebar) ??
    (sidebar === "sidebar" ? navigation.automaticSidebar : undefined)
  )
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
      children: node.children?.filter((child) => child.kind !== "separator").map(item),
    }
  }
  return {
    items: state?.nodes.filter((node) => node.kind !== "separator").map(item) ?? [],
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
  const sections = productSectionNodes(product)
  const section = sections.find(state.isActive) ?? sections[0]
  const groups = section?.children ?? product.children ?? []
  const local = createNavigationBehavior({ ...view, nodes: groups }, documentKey)
  return navigationBands(nodes, product, sections, section, local)
}

/** Choose sibling sets independently. No role or view name determines a level. */
export function navigationBands(
  nodes: readonly NavigationPlacement[],
  product: NavigationPlacement,
  sections: readonly NavigationPlacement[],
  section: NavigationPlacement | undefined,
  local: ReturnType<typeof createNavigationBehavior>,
) {
  const destinations = (items: readonly NavigationPlacement[]) =>
    items.flatMap((node) => {
      const route = entryRoute(node) ?? node.route
      return route ? [{ ...node, route }] : []
    })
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
  }
}

export function productSectionNodes(product: NavigationPlacement) {
  return (product.children ?? []).filter((node) => node.kind === "section" && entryRoute(node))
}

/** Enumerate the document placements of each product in a publication's visible navigation. */
export function visitProductDocuments(
  views: readonly PublishedNavigation[],
  visit: (product: string, document: string, route: string, section?: string) => void,
) {
  function walk(node: NavigationPlacement, product: string, section?: string) {
    if (node.document && node.route) visit(product, node.document, node.route, section)
    for (const child of node.children ?? []) walk(child, product, section)
  }
  for (const view of views)
    if (view.name === "products")
      for (const product of productNodes(view)) {
        if (product.document && product.route) visit(product.id, product.document, product.route)
        const sections = new Set(productSectionNodes(product))
        for (const child of product.children ?? [])
          walk(child, product.id, sections.has(child) ? child.id : undefined)
      }
}

/** Mount a publication-relative route without modifying external links. */
export function mountNavigationRoute(basePath: string | undefined, route: string) {
  const base = basePath?.replace(/\/$/, "") ?? ""
  if (!base || !route.startsWith("/") || route.startsWith("//")) return route
  return base + route
}

/** Resolve navigation once for the current document, independent of the rendering framework. */
export function planNavigationChrome(
  navigation: Navigation,
  documentKey: string,
  sidebarSetting: string | false | undefined,
  chrome?: import("@docs-sdk-dev/core/theme").SiteThemeChrome,
  navigationPreset?: import("@docs-sdk-dev/core/theme").ThemeConfig["navigationPreset"],
) {
  const viewState = (name: string, depth = 0) => {
    const model = navigation.views?.[name]
    return model && navigationLevel(model, documentKey, depth)
  }
  const sidebarView =
    sidebarSetting === false
      ? undefined
      : viewState(chrome?.tree?.view ?? sidebarSetting ?? "sidebar", chrome?.tree?.depth)
  const headerView = viewState("header")
  const productsView = navigation.views?.products
  const regions = chrome?.regions
  const brand = regions?.brand?.[0]
  const primary = regions?.primary?.[0]
  const brandView =
    brand && "view" in brand && brand.presentation === "brand" && !brand.when
      ? viewState(brand.view, brand.depth)
      : undefined
  const activeBrand = brandView?.nodes.find(brandView.isActive) ?? brandView?.nodes[0]
  const tabs =
    primary &&
    "view" in primary &&
    primary.presentation === "tabs" &&
    regions?.primary?.length === 1 &&
    !primary.when &&
    !primary.label
      ? viewState(primary.view, primary.depth)
      : undefined
  const composed =
    brandView && activeBrand && sidebarView
      ? navigationBands(
          brandView.nodes,
          activeBrand,
          tabs?.nodes ?? [],
          tabs?.nodes.find(tabs.isActive),
          sidebarView,
        )
      : undefined
  const products =
    composed ??
    (navigationPreset === "products" && productsView
      ? productNavigation(productsView, documentKey)
      : undefined)
  const productScope = products?.product.kind === "product" ? products : undefined
  const brandLabel = brand && "view" in brand ? brand.label : undefined
  const composition = { ...regions }
  if (composed) {
    if (composition.brand && composition.brand.length > 1)
      composition.brand = composition.brand.slice(1)
    else delete composition.brand
    if (tabs) delete composition.primary
  }
  const placed = new Set(
    Object.values(composition ?? {}).flatMap((items) =>
      items.flatMap((item) => ("action" in item ? [item.action] : [])),
    ),
  )

  const placementRoute = (node: NavigationPlacement): string | undefined =>
    node.route ?? node.children?.map(placementRoute).find(Boolean)
  function links(state: ReturnType<typeof navigationLevel>) {
    return state.nodes.flatMap((node) => {
      const route = placementRoute(node)
      return route ? [{ node, route, active: state.isActive(node) }] : []
    })
  }
  function attributes(item: ChromeItem, reading: Readonly<Record<string, unknown>>) {
    return {
      "data-presentation": "presentation" in item ? item.presentation : undefined,
      "data-docs-visible-when": item.when ? JSON.stringify(item.when) : undefined,
      hidden:
        item.when && Object.entries(item.when).some(([name, value]) => reading[name] !== value),
      "data-docs-chrome-action": "action" in item ? item.action : undefined,
    }
  }
  return {
    viewState,
    sidebarView,
    headerView,
    products,
    productScope,
    brandLabel,
    composition,
    placed,
    links,
    attributes,
  }
}
