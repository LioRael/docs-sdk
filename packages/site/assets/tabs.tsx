import type { IslandContext } from "@docs-sdk-dev/web/context-bridge"
import { watchContentTabAnchor } from "@docs-sdk-dev/web/choices"
import { ContentTabs } from "@docs-sdk-dev/solid/content/choices"
import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { mountBoundCases, prepareTabs } from "./tab-state.ts"

const { Root: Tabs, List: TabsList, Panel: TabsPanel, Trigger: TabsTab } = ContentTabs

function enhance(list: HTMLUListElement, signal: AbortSignal, bridge?: IslandContext) {
  const state = prepareTabs(list, signal, bridge)
  const preview = list.parentElement?.matches("[data-docs-tab-preview]") ? list.parentElement : null
  if (!state) {
    preview?.replaceWith(list)
    return
  }
  const { model, panels, code } = state
  const containers = new Map<string, HTMLElement>()
  const host = document.createElement("div")
  const fumadocs = document.documentElement.dataset.docsSkin === "fumadocs"
  host.className = "docs-tabs"
  if (code) host.setAttribute("data-docs-code-tabs", "")
  if (list.hasAttribute("data-docs-package-install"))
    host.setAttribute("data-docs-package-install", "")
  const fallback = preview ?? list
  fallback.before(host)
  const [value, setValue] = createSignal(model.selected())
  const dispose = render(() => {
    const stop = model.subscribe?.(() => setValue(model.selected()))
    if (stop) signal.addEventListener("abort", stop, { once: true })
    return (
      <Tabs
        value={value()}
        onValueChange={(next, details) => {
          if (next === null || !model.select(next)) details.cancel()
          else setValue(next)
        }}
        hiddenUntilFound
      >
        <TabsList class={fumadocs ? "code-group-tabs" : undefined} aria-label={model.label}>
          {panels.map((panel) => (
            <TabsTab value={panel.value} disabled={!model.available(panel.value)}>
              {panel.label}
            </TabsTab>
          ))}
        </TabsList>
        {panels.map((panel) => (
          <TabsPanel value={panel.value}>
            <div
              ref={(element) => {
                containers.set(panel.value, element)
                element.append(...panel.nodes)
              }}
            />
          </TabsPanel>
        ))}
      </Tabs>
    )
  }, host)
  signal.addEventListener("abort", dispose, { once: true })
  fallback.remove()
  watchContentTabAnchor(
    host,
    (target) => panels.find((panel) => containers.get(panel.value)?.contains(target))?.value,
    (next) => {
      if (!model.available(next)) return false
      setValue(next)
      return true
    },
    signal,
  )
}

export function mount(signal: AbortSignal, bridge?: IslandContext) {
  mountBoundCases(signal, bridge)
  for (const list of document.querySelectorAll<HTMLUListElement>("ul[data-docs-tabs]"))
    enhance(list, signal, bridge)
}
