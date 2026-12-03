import {
  contextChoice,
  observeBoundCase,
  type IslandContext,
} from "@docs-sdk-dev/web/context-bridge"
import {
  contentTabValue,
  createContentTabsModel,
  watchContentTabAnchor,
} from "@docs-sdk-dev/web/choices"
import { ContentTabs } from "@docs-sdk-dev/solid/content/choices"
import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import {
  mayReadPageContext,
  pageContext,
  selectChoice,
  supportedChoice,
  watchPackageManager,
} from "./package-manager.ts"

const { Root: Tabs, List: TabsList, Panel: TabsPanel, Trigger: TabsTab } = ContentTabs

function enhance(list: HTMLUListElement, signal: AbortSignal, bridge?: IslandContext) {
  const key = list.dataset.docsBoundKey
  const install = list.hasAttribute("data-docs-package-install")
  const preference = install ? "packageManager" : list.dataset.docsPreference
  const choiceKey = key ?? preference
  const binding =
    choiceKey && mayReadPageContext("Tabs", choiceKey)
      ? bridge?.(
          "Tabs",
          list.dataset.docsBoundScope ? JSON.parse(list.dataset.docsBoundScope) : undefined,
          signal,
          {
            section: list.closest<HTMLElement>("[data-docs-context-section]")?.dataset
              .docsContextSection,
          },
        )
      : undefined
  if (key && !binding) return
  const panels = Array.from(list.children, (item, index) => {
    const heading = item.firstElementChild
    const label = heading?.textContent.trim() ?? ""
    const value = contentTabValue(index, label, {
      value: (item as HTMLElement).dataset.docsTabValue,
      install,
      preference,
    })
    return {
      item,
      label,
      value,
      nodes: Array.from(item.childNodes).filter((node) => node !== heading),
    }
  })
  const model = createContentTabsModel(
    panels,
    choiceKey && binding
      ? contextChoice(binding, choiceKey)
      : preference
        ? {
            current: () => pageContext()[preference],
            available: (value) => supportedChoice(preference, value),
            select: (value) => selectChoice(preference, value),
            subscribe(listener) {
              const lifetime = new AbortController()
              watchPackageManager(listener, lifetime.signal)
              return () => lifetime.abort()
            },
          }
        : undefined,
  )
  if (!model) return
  const containers = new Map<string, HTMLElement>()
  const host = document.createElement("div")
  const fumadocs = document.documentElement.dataset.docsPreset === "fumadocs"
  host.className = "docs-tabs"
  if (install || list.hasAttribute("data-docs-code-tabs"))
    host.setAttribute("data-docs-code-tabs", "")
  list.before(host)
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
  list.remove()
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
  for (const panel of document.querySelectorAll<HTMLElement>("[data-docs-bound-case]")) {
    const when = JSON.parse(panel.dataset.docsBoundCase!) as Record<string, string>
    const context = bridge?.(
      panel.dataset.docsBoundGrant ?? "Tabs",
      panel.dataset.docsBoundScope ? JSON.parse(panel.dataset.docsBoundScope) : undefined,
      signal,
      {
        section: panel.closest<HTMLElement>("[data-docs-context-section]")?.dataset
          .docsContextSection,
      },
    )
    if (context)
      signal.addEventListener(
        "abort",
        observeBoundCase(context, when, (active) => {
          panel.hidden = !active
        }),
        { once: true },
      )
  }
  for (const list of document.querySelectorAll<HTMLUListElement>("ul[data-docs-tabs]"))
    enhance(list, signal, bridge)
}
