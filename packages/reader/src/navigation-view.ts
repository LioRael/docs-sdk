import type { NavigableDocument, NavigationNode } from "./directory-navigation.js"
import { DocsError } from "./model.js"
import { matchesCondition, type Condition } from "./condition.js"
import type { Context } from "./semantic.js"

export interface NavigationPresentation {
  theme?: string | null
  toc?: boolean
  outlineActions?: boolean
  sidebar?: string | false
}

export interface NavigationPlacement {
  presentation?: NavigationPresentation
  id: string
  title: string
  kind: string
  description?: string
  icon?: string
  defaultOpen?: boolean
  collapsible?: boolean
  route?: string
  document?: string
  availability?: Context
  when?: Condition
  children?: NavigationPlacement[]
}
export interface PublishedNavigation {
  name: string
  context: Context
  nodes: NavigationPlacement[]
  /** Matching fact revisions used by query placements. */
  reads: { variant: string; revision: string }[]
}

export function selectNavigationView(
  views: readonly PublishedNavigation[],
  name: string,
  context: Context,
) {
  const size = Object.keys(context).length
  return views.find(
    (view) =>
      view.name === name &&
      Object.keys(view.context).length === size &&
      matchesCondition(view.context, context),
  )
}

/** Convert an already selected directory into the same placement model as an authored sidebar. */
export function automaticSidebar(
  sections: readonly NavigationNode[],
  context: Context,
  byRoute: ReadonlyMap<string, Pick<NavigableDocument, "key" | "availability">>,
): PublishedNavigation {
  function group(node: NavigationNode): NavigationPlacement {
    return {
      id: "scope:" + node.scope,
      kind: "group",
      title: node.label,
      children: [
        ...node.items.map(({ entity, route, title }) => {
          const target = byRoute.get(route)
          return {
            id: entity,
            kind: "document",
            title,
            route,
            document: target?.key,
            ...(target?.availability && { availability: target.availability }),
          }
        }),
        ...node.children.map(group),
      ],
    }
  }
  return { name: "sidebar", context, nodes: sections.map(group), reads: [] }
}

/** Prune inapplicable destinations and groups that lose all their children. */
export function filterNavigationView(
  view: PublishedNavigation,
  context: Context,
  include?: (placement: NavigationPlacement) => boolean,
): PublishedNavigation {
  function filter(nodes: NavigationPlacement[]): NavigationPlacement[] {
    const visible: NavigationPlacement[] = []
    let changed = false
    for (const node of nodes) {
      if (
        !matchesCondition(node.availability, context) ||
        !matchesCondition(node.when, context) ||
        (include !== undefined && !include(node))
      ) {
        changed = true
        continue
      }
      const children = node.children && filter(node.children)
      if (node.children?.length && !children?.length) {
        changed = true
        continue
      }
      if (children !== node.children) {
        changed = true
        visible.push({ ...node, children })
      } else visible.push(node)
    }
    const pruned = trimNavigationSeparators(visible)
    return changed || pruned !== visible ? pruned : nodes
  }
  const nodes = filter(view.nodes)
  return nodes === view.nodes ? view : { ...view, nodes }
}

/** Drop separators without visible destinations around them. */
export function trimNavigationSeparators(nodes: NavigationPlacement[]): NavigationPlacement[] {
  if (!nodes.some((node) => node.kind === "separator")) return nodes
  const visible: NavigationPlacement[] = []
  let separator: NavigationPlacement | undefined
  for (const node of nodes) {
    if (node.kind === "separator") {
      separator = node
    } else {
      if (separator && (separator.title || visible.length)) visible.push(separator)
      separator = undefined
      visible.push(node)
    }
  }
  return visible.length === nodes.length ? nodes : visible
}

/** The first placement of a document is its default. A host retaining a placement may select its other path. */
export function navigationPath(view: PublishedNavigation, documentKey: string, placement?: string) {
  const links: NavigationPlacement[] = []
  let trail: NavigationPlacement[] = []
  let position = -1
  function visit(nodes: readonly NavigationPlacement[], parents: NavigationPlacement[]) {
    for (const node of nodes) {
      if (node.route) {
        if (node.document === documentKey && (placement ? node.id === placement : position < 0)) {
          trail = [...parents, node]
          position = links.length
        }
        links.push(node)
      }
      if (node.children) visit(node.children, [...parents, node])
    }
  }
  visit(view.nodes, [])
  if (placement && position < 0)
    throw new DocsError("DOCS_NAVIGATION_PLACEMENT", "Unknown placement for this document.", {
      source: placement,
    })
  return {
    current: trail.at(-1),
    breadcrumbs: trail,
    previous: position > 0 ? links[position - 1] : undefined,
    next: position >= 0 ? links[position + 1] : undefined,
  }
}

/** Merge presentations along the canonical sidebar placement, irrespective of the entry URL. */
export function navigationPresentation(
  views: Readonly<Record<string, PublishedNavigation>> | undefined,
  documentKey: string,
): NavigationPresentation {
  const sidebar = views?.sidebar
  if (!sidebar) return {}
  const { breadcrumbs } = navigationPath(sidebar, documentKey)
  return Object.assign(
    {},
    ...breadcrumbs.map((placement) => placement.presentation),
  ) as NavigationPresentation
}

/** Resolve page-local presentation over the canonical navigation placement's defaults. */
export function resolveDocumentPresentation(
  document: { key: string; presentation?: NavigationPresentation },
  navigation: { views?: Readonly<Record<string, PublishedNavigation>> },
) {
  const group = navigationPresentation(navigation.views, document.key)
  return {
    group,
    theme: group.theme,
    toc: document.presentation?.toc ?? group.toc ?? true,
    outlineActions: document.presentation?.outlineActions ?? group.outlineActions ?? true,
    sidebar: document.presentation?.sidebar ?? group.sidebar ?? "sidebar",
  }
}
