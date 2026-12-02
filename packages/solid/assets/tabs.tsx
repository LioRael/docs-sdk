import { pageContext, selectChoice, supportedChoice, watchPackageManager } from "./package-manager.ts"
import { fragment } from "./fragment.ts"
import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"

function linkedElement() {
  return document.getElementById(fragment())
}

function enhance(list: HTMLUListElement, signal: AbortSignal) {
  const install = list.hasAttribute("data-docs-package-install")
  const dimension = install ? "packageManager" : list.dataset.docsPreference
  const panels = Array.from(list.children, (item, index) => {
    const heading = item.firstElementChild
    const label = heading?.textContent.trim()
    return { item, label, value: dimension && label ? (install ? label.toLowerCase() : label) : String(index),
      nodes: Array.from(item.childNodes).filter(node => node !== heading) }
  })
  if (!panels.length || panels.some(panel => !panel.label)) return
  const selected = () => dimension ? pageContext()[dimension] ?? panels.find(panel => supportedChoice(dimension, panel.value))?.value ?? null : panels[0]!.value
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
    const [value, setValue] = createSignal<string | null>(linkedPanel()?.value ?? selected())
    if (dimension) watchPackageManager(() => setValue(selected()), signal)
    window.addEventListener("hashchange", () => {
      const panel = linkedPanel()
      if (panel) {
        setValue(panel.value)
        requestAnimationFrame(() => { if (!signal.aborted) linkedElement()?.scrollIntoView() })
      }
    }, { signal })
    return <Tabs value={value()} onValueChange={next => {
      setValue(next)
      if (dimension && next) selectChoice(dimension, next)
    }} hiddenUntilFound>
      <TabsList class={fumadocs ? "code-group-tabs" : undefined} aria-label={panels.map(panel => panel.label).join(" / ")}>
        {panels.map(panel => <TabsTab value={panel.value} disabled={!!dimension && !supportedChoice(dimension, panel.value)}>{panel.label}</TabsTab>)}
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
