"use client"

import { createElement, useMemo, type ReactNode } from "react"
import { Tree, type TreeItemData } from "@ui-sdk/react/tree"
import type { NavigationPlacement, PublishedNavigation } from "@docs-sdk-dev/core/reader"
import { createNavigationBehavior } from "@docs-sdk-dev/web/navigation"

export function InteractiveNavigationTree({
  view,
  documentKey,
  placement,
  label = "Documentation",
  navigate,
}: {
  view: PublishedNavigation
  documentKey: string
  placement?: string
  label?: string
  navigate?(route: string, placement: string): void
}): ReactNode {
  const { items, current, expanded, routes } = useMemo(() => {
    const state = createNavigationBehavior(view, documentKey, placement)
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
      items: state.nodes.map(item),
      current: state.current?.id,
      expanded: state.expanded,
      routes,
    }
  }, [view, documentKey, placement])
  return createElement(Tree<"none">, {
    mode: "none",
    "aria-label": label,
    items,
    current,
    defaultExpanded: expanded,
    onAction(value, { event }) {
      const route = routes.get(value)
      if (
        !navigate ||
        !route ||
        (event instanceof MouseEvent &&
          (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey))
      )
        return
      event?.preventDefault()
      navigate(route, value)
    },
  })
}
