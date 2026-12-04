import { DocsError } from "./model.js"
import type { Context } from "./semantic.js"

export interface NavigationPlacement {
  id: string
  title: string
  kind: string
  description?: string
  route?: string
  document?: string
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
      Object.entries(view.context).every(([key, value]) => context[key] === value),
  )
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
