import { createElement, useLayoutEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { ContentTabs } from "@docs-sdk-dev/react/client"
import type { IslandContext } from "@docs-sdk-dev/web/context-bridge"
import { watchContentTabAnchor } from "@docs-sdk-dev/web/choices"
import { mountBoundCases, prepareTabs } from "./tab-state.ts"

export function mountTabs(signal: AbortSignal, bridge?: IslandContext) {
  if (signal.aborted) return
  mountBoundCases(signal, bridge)
  for (const list of document.querySelectorAll<HTMLUListElement>("ul[data-docs-tabs]")) {
    if (list.closest("[data-docs-react-native]")) continue
    const tabs = prepareTabs(list, signal, bridge)
    if (!tabs) continue
    const { model, panels, code } = tabs
    const host = list.closest<HTMLElement>(".docs-tabs") ?? document.createElement("div")
    if (!host.isConnected) list.replaceWith(host)
    host.classList.add("docs-tabs")
    if (code) host.setAttribute("data-docs-code-tabs", "")
    if (list.hasAttribute("data-docs-package-install"))
      host.setAttribute("data-docs-package-install", "")
    const root = createRoot(host)
    const containers = new Map<string, HTMLElement>()
    function PanelList() {
      const [value, setValue] = useState(model.selected)
      useLayoutEffect(() => {
        const stop = model.subscribe?.(() => setValue(model.selected()))
        const lifetime = new AbortController()
        watchContentTabAnchor(
          host,
          (target) => panels.find((panel) => containers.get(panel.value)?.contains(target))?.value,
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
      }, [])
      return createElement(
        ContentTabs.Root,
        {
          value,
          onValueChange(next, details) {
            if (next === null || !model.select(next)) details.cancel()
            else setValue(next)
          },
        },
        createElement(
          ContentTabs.List,
          { "aria-label": model.label },
          panels.map(({ value, label }) =>
            createElement(
              ContentTabs.Trigger,
              { key: value, value, disabled: !model.available(value) },
              label,
            ),
          ),
        ),
        panels.map(({ value, nodes }) =>
          createElement(
            ContentTabs.Panel,
            { key: value, value, keepMounted: true },
            createElement("div", {
              ref(element: HTMLDivElement | null) {
                if (element) {
                  containers.set(value, element)
                  element.append(...nodes)
                }
              },
            }),
          ),
        ),
      )
    }
    root.render(createElement(PanelList))
    signal.addEventListener("abort", () => root.unmount(), { once: true })
  }
}
