import { pageContext, selectChoice, supportedChoice, watchPackageManager } from "./package-manager.ts"
import { fragment } from "./fragment.ts"
import { createSignal } from "solid-js"
import { render } from "@solidjs/web"
import { ContentTabs, createChoiceBehavior } from "@docs-sdk-dev/solid/content/choices"
const { Root: Tabs, List: TabsList, Panel: TabsPanel, Trigger: TabsTab } = ContentTabs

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
  const choice = createChoiceBehavior(panels.map(panel => panel.value), {
    current: () => dimension ? pageContext()[dimension] : undefined,
    available: value => !dimension || supportedChoice(dimension, value),
    select: value => { if (dimension) selectChoice(dimension, value) },
  })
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
    const [value, setValue] = createSignal<string | null>(linkedPanel()?.value ?? choice.selected())
    if (dimension) watchPackageManager(() => setValue(choice.selected()), signal)
    window.addEventListener("hashchange", () => {
      const panel = linkedPanel()
      if (panel) {
        setValue(panel.value)
        requestAnimationFrame(() => { if (!signal.aborted) linkedElement()?.scrollIntoView() })
      }
    }, { signal })
    return <Tabs value={value()} onValueChange={next => {
      setValue(next)
      if (next) choice.select(next)
    }} hiddenUntilFound>
      <TabsList class={fumadocs ? "code-group-tabs" : undefined} aria-label={panels.map(panel => panel.label).join(" / ")}>
        {panels.map(panel => <TabsTab value={panel.value} disabled={!choice.available(panel.value)}>{panel.label}</TabsTab>)}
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
