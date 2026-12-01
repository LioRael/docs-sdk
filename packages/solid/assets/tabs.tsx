import { packageManager, selectPackageManager, watchPackageManager } from "./package-manager.ts"
import { fragment } from "./fragment.ts"
import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"

function linkedElement() {
  return document.getElementById(fragment())
}

function enhance(list: HTMLUListElement, signal: AbortSignal) {
  const install = list.hasAttribute("data-docs-package-install")
  const fixed = install && list.closest<HTMLElement>("main[data-docs-edition-manager]")?.dataset.docsEditionManager
  const panels = Array.from(list.children, (item, index) => {
    const heading = item.firstElementChild
    const label = heading?.textContent.trim()
    return { item, label, value: install && label ? label.toLowerCase() : String(index),
      nodes: Array.from(item.childNodes).filter(node => node !== heading) }
  })
  if (!panels.length || panels.some(panel => !panel.label)) return
  const containers = new Map<string, HTMLElement>()
  const linkedPanel = () => {
    const target = linkedElement()
    return target && panels.find(panel => (containers.get(panel.value) ?? panel.item).contains(target))
  }
  const host = document.createElement("div")
  const fumadocs = document.documentElement.dataset.docsPreset === "fumadocs"
  host.className = "docs-tabs"
  list.before(host)
  const dispose = render(() => {
    const [value, setValue] = createSignal<string | null>(linkedPanel()?.value ?? (install && packageManager() || panels[0]!.value))
    if (install) watchPackageManager(() => setValue(packageManager() ?? panels[0]!.value), signal)
    window.addEventListener("hashchange", () => {
      const panel = linkedPanel()
      if (panel) {
        setValue(panel.value)
        requestAnimationFrame(() => { if (!signal.aborted) linkedElement()?.scrollIntoView() })
      }
    }, { signal })
    return <Tabs value={value()} onValueChange={next => {
      setValue(next)
      if (install && next) selectPackageManager(next)
    }} hiddenUntilFound>
      <TabsList class={fumadocs ? "code-group-tabs" : undefined} aria-label={panels.map(panel => panel.label).join(" / ")}>
        {panels.map(panel => <TabsTab value={panel.value} disabled={!!fixed && fixed !== panel.value}>{panel.label}</TabsTab>)}
      </TabsList>
      {panels.map(panel => <TabsPanel value={panel.value}>
        <div ref={element => { containers.set(panel.value, element); element.append(...panel.nodes) }} />
      </TabsPanel>)}
    </Tabs>
  }, host)
  signal.addEventListener("abort", dispose, { once: true })
  list.remove()
}

export function mount(signal: AbortSignal) {
  for (const list of document.querySelectorAll<HTMLUListElement>("ul[data-docs-tabs]")) enhance(list, signal)
}
