"use client"

import { createElement, useEffect, useRef, useState, type ReactNode } from "react"
import type { ContentScope } from "@docs-sdk-dev/core"
import { ContentTabs } from "./choices.js"
import { useBoundContext } from "./context.js"

interface Panel {
  value: string
  label: string
  content: ReactNode
  hidden?: boolean
}

/** SSR keeps the portable list readable until React attaches the UI SDK controls. */
export function ProgressiveTabs({
  panels,
  binding,
  scope,
}: {
  panels: readonly Panel[]
  binding?: string
  scope?: ContentScope
}): ReactNode {
  const surface = useRef<HTMLDivElement>(null)
  const [value, setValue] = useState<string>()
  const context = useBoundContext(binding ? "Tabs" : undefined, scope)
  useEffect(() => {
    if (!binding || !context) return
    const selected = () => {
      const next = context.get(binding)
      if (typeof next === "string" && panels.some((panel) => panel.value === next)) setValue(next)
    }
    selected()
    return context.subscribe(binding, selected)
  }, [binding, context, panels])
  useEffect(() => {
    if (binding) return
    const selectAnchor = () => {
      let id: string
      try {
        id = decodeURIComponent(location.hash.slice(1))
      } catch {
        return false
      }
      const choice =
        id && document.getElementById(id)?.closest<HTMLElement>("[data-docs-tab-value]")
      if (!choice || !surface.current?.contains(choice)) return false
      const next = choice.dataset.docsTabValue
      if (!panels.some((panel) => panel.value === next)) return false
      setValue(next)
      return true
    }
    if (!selectAnchor()) setValue(panels[0]?.value)
    window.addEventListener("hashchange", selectAnchor)
    return () => window.removeEventListener("hashchange", selectAnchor)
  }, [binding, panels])

  const { Root, List, Trigger, Panel } = ContentTabs
  return createElement(
    "div",
    { className: "docs-tabs", ref: surface },
    value === undefined
      ? createElement(
          "ul",
          { "data-docs-tabs": "panels" },
          panels.map((panel) =>
            createElement(
              "li",
              { key: panel.value, "data-docs-tab-value": panel.value, hidden: panel.hidden },
              createElement("p", null, createElement("strong", null, panel.label)),
              panel.content,
            ),
          ),
        )
      : createElement(
          Root,
          {
            value,
            onValueChange: (next) => {
              if (!next) return
              if (binding) context?.set(binding, next)
              else setValue(next)
            },
          },
          createElement(
            List,
            { "aria-label": panels.map((panel) => panel.label).join(" / ") },
            panels.map((panel) =>
              createElement(
                Trigger,
                {
                  key: panel.value,
                  value: panel.value,
                  disabled: !!(binding && !context?.options(binding)?.includes(panel.value)),
                },
                panel.label,
              ),
            ),
          ),
          panels.map((panel) =>
            createElement(
              Panel,
              { key: panel.value, value: panel.value, keepMounted: true },
              createElement("div", { "data-docs-tab-value": panel.value }, panel.content),
            ),
          ),
        ),
  )
}
