import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/solid/tabs"

function linkedElement() {
  try { return document.getElementById(decodeURIComponent(location.hash.slice(1))) }
  catch { return null }
}

function enhance(list: HTMLUListElement) {
  const panels = Array.from(list.children, (item, index) => {
    const heading = item.firstElementChild
    return { item, label: heading?.textContent.trim(), value: String(index),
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
  render(() => {
    const [value, setValue] = createSignal<string | null>(linkedPanel()?.value ?? "0")
    window.addEventListener("hashchange", () => {
      const panel = linkedPanel()
      if (panel) {
        setValue(panel.value)
        requestAnimationFrame(() => linkedElement()?.scrollIntoView())
      }
    })
    return <Tabs value={value()} onValueChange={setValue} hiddenUntilFound>
      <TabsList class={fumadocs ? "code-group-tabs" : undefined} aria-label={panels.map(panel => panel.label).join(" / ")}>
        {panels.map(panel => <TabsTab value={panel.value}>{panel.label}</TabsTab>)}
      </TabsList>
      {panels.map(panel => <TabsPanel value={panel.value}>
        <div ref={element => { containers.set(panel.value, element); element.append(...panel.nodes) }} />
      </TabsPanel>)}
    </Tabs>
  }, host)
  list.remove()
}

export function mount() {
  for (const list of document.querySelectorAll<HTMLUListElement>("ul[data-docs-tabs]")) enhance(list)
}
