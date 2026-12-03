"use client"

import { createElement, useMemo, type ComponentProps, type ReactNode } from "react"
import {
  Tree,
  TreeGroup,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
  visibleTreeRows,
} from "@ui-sdk/react/tree"
import {
  createNavigationTreeModel,
  namedNavigationView,
  type NavigationTreeInput,
} from "@docs-sdk-dev/web/navigation"

export function useNavigationTreeModel(input: NavigationTreeInput) {
  const state = "state" in input ? input.state : undefined
  const view =
    "view" in input
      ? input.view
      : "navigation" in input
        ? namedNavigationView(input.navigation, input.name)
        : undefined
  const documentKey = "documentKey" in input ? input.documentKey : undefined
  const placement = "placement" in input ? input.placement : undefined
  return useMemo(() => createNavigationTreeModel(input), [state, view, documentKey, placement])
}

type TreeOptions = Pick<
  ComponentProps<typeof Tree<"none">>,
  "expanded" | "onExpandedChange" | "onHighlight" | "controller" | "children"
>

export type InteractiveNavigationTreeProps = NavigationTreeInput &
  TreeOptions & {
    label?: string
    navigate?(route: string, placement: string): void
  }

export function InteractiveNavigationTree(props: InteractiveNavigationTreeProps): ReactNode {
  const {
    label = "Documentation",
    navigate,
    expanded,
    onExpandedChange,
    onHighlight,
    controller,
    children,
  } = props
  const model = useNavigationTreeModel(props)
  return createElement(Tree<"none">, {
    mode: "none",
    "aria-label": label,
    items: model.items,
    current: model.current,
    defaultExpanded: model.expanded,
    expanded,
    onExpandedChange,
    onHighlight,
    controller,
    children,
    onAction(value, { event }) {
      model.activate(value, event, navigate)
    },
  })
}

export const NavigationTreeParts = {
  Root: Tree,
  Group: TreeGroup,
  Item: TreeItem,
  Label: TreeItemLabel,
  Indicator: TreeItemIndicator,
}

export { visibleTreeRows }
