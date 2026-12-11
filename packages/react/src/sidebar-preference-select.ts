"use client"

import { createElement, type ReactNode } from "react"
import { Select, SelectContent, SelectList, SelectTrigger, SelectValue } from "@ui-sdk/react/select"

export function SidebarPreferenceSelect({
  label,
  leading,
  value,
  defaultOpen,
  items,
  select,
}: {
  label: string
  leading: ReactNode
  value: string | undefined
  defaultOpen?: boolean
  items: readonly { value: string; label: string; disabled?: boolean }[]
  select(value: string): void
}): ReactNode {
  return createElement(
    Select<string>,
    {
      virtualFocus: true,
      defaultOpen,
      items: [...items],
      value: value ?? null,
      onValueChange(next: string | null) {
        if (next !== null) select(next)
      },
    },
    createElement(SelectTrigger, { "aria-label": label }, leading, createElement(SelectValue)),
    createElement(
      SelectContent,
      {
        className: "docs-control-menu docs-control-menu--dimension",
        align: "start",
        sideOffset: 4,
        alignItemWithTrigger: false,
      },
      createElement(SelectList),
    ),
  )
}
