"use client"

import { createElement, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import type { ContextScopeIdentity } from "@docs-sdk-dev/core/context"
import type { ContentScope } from "@docs-sdk-dev/core"
import { createContentTabsModel, watchContentTabAnchor } from "@docs-sdk-dev/web/choices"
import { contextChoice } from "@docs-sdk-dev/web/context-bridge"
import { ContentTabs } from "./choices.js"
import { useBoundContext } from "./context.js"

interface Panel {
  value: string
  label: string
  content: ReactNode
}

export function ProgressiveTabs({
  panels,
  binding,
  scope,
  identity,
  code,
  install,
  fallback,
}: {
  panels: readonly Panel[]
  binding?: string
  scope?: ContentScope
  identity?: ContextScopeIdentity
  code?: boolean
  install?: boolean
  fallback: ReactNode
}): ReactNode {
  const surface = useRef<HTMLDivElement>(null)
  const [value, setValue] = useState<string | null>()
  const context = useBoundContext(binding ? "Tabs" : undefined, scope, identity)
  const model = useMemo(
    () =>
      createContentTabsModel(
        panels,
        binding && context ? contextChoice(context, binding) : undefined,
      ),
    [binding, context, panels],
  )
  useEffect(() => {
    const host = surface.current
    if (!model || !host || (binding && !context)) return
    const lifetime = new AbortController()
    const sync = () => setValue(model.selected())
    sync()
    const stop = model.subscribe?.(sync)
    watchContentTabAnchor(
      host,
      (target) => {
        if (!host.contains(target)) return
        for (
          let element: HTMLElement | null = target;
          element !== host && element;
          element = element.parentElement
        ) {
          if (element.dataset.docsTabValue !== undefined && element.closest(".docs-tabs") === host)
            return element.dataset.docsTabValue
        }
      },
      (next) => {
        if (!model.available(next)) return false
        setValue(next)
        return true
      },
      lifetime.signal,
    )
    return () => {
      stop?.()
      lifetime.abort()
    }
  }, [binding, context, model])

  const { Root, List, Trigger, Panel } = ContentTabs
  const enhanced = model && (!binding || context) && value !== undefined
  return createElement(
    "div",
    {
      className: "docs-tabs",
      ref: surface,
      "data-docs-code-tabs": enhanced && code ? "" : undefined,
      "data-docs-package-install": enhanced && install ? "" : undefined,
    },
    enhanced
      ? createElement(
          Root,
          {
            value,
            onValueChange: (next, details) => {
              if (next === null || !model.select(next)) details.cancel()
              else setValue(next)
            },
          },
          createElement(
            List,
            { "aria-label": model.label },
            panels.map((panel) =>
              createElement(
                Trigger,
                { key: panel.value, value: panel.value, disabled: !model.available(panel.value) },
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
        )
      : fallback,
  )
}
