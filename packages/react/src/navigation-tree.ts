"use client"

import { createElement, useMemo, type ReactNode } from "react"
import { Tree } from "@ui-sdk/react/tree"
import { createNavigationTreeModel, type NavigationTreeInput } from "@docs-sdk-dev/web/navigation"

export function InteractiveNavigationTree(
  props: NavigationTreeInput & {
    label?: string
    navigate?(route: string, placement: string): void
  },
): ReactNode {
  const { label = "Documentation", navigate } = props
  const state = "state" in props ? props.state : undefined
  const view = "view" in props ? props.view : undefined
  const documentKey = "view" in props ? props.documentKey : undefined
  const placement = "view" in props ? props.placement : undefined
  const model = useMemo(
    () => createNavigationTreeModel(props),
    [state, view, documentKey, placement],
  )
  return createElement(Tree<"none">, {
    mode: "none",
    "aria-label": label,
    items: model.items,
    current: model.current,
    defaultExpanded: model.expanded,
    onAction(value, { event }) {
      model.activate(value, event, navigate)
    },
  })
}
