import { appearanceIcons } from "@docs-sdk-dev/web/appearance"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"
import { preference } from "./preference.ts"

export function appearanceGlyph() {
  const ns = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(ns, "svg")
  const path = document.createElementNS(ns, "path")
  for (const [name, value] of Object.entries({
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    "stroke-width": "2",
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
    "aria-hidden": "true",
  }))
    svg.setAttribute(name, value)
  svg.append(path)
  return { svg, path }
}

export function mountCompactAppearanceEntry(
  host: HTMLElement,
  report: (error: unknown) => void,
  load: () => Promise<{ mount(host: HTMLElement, defaultOpen: boolean): void }>,
) {
  const labels = readClientLabels()
  const options = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }
  const trigger = document.createElement("button")
  const value = document.createElement("span")
  const { svg: glyph, path: icon } = appearanceGlyph()
  glyph.setAttribute("width", "14")
  glyph.setAttribute("height", "14")
  trigger.type = "button"
  trigger.dataset.slot = "select-trigger"
  value.dataset.slot = "select-value"
  trigger.setAttribute("aria-label", labels.appearance)
  trigger.setAttribute("aria-haspopup", "listbox")
  trigger.setAttribute("aria-expanded", "false")
  trigger.setAttribute("role", "combobox")
  trigger.append(glyph, value)
  host.append(trigger)

  function sync() {
    const current = preference.get().value
    icon.setAttribute("d", appearanceIcons[current])
    value.textContent = options[current]
  }
  const unsubscribe = preference.subscribe(sync)
  sync()
  host.hidden = false

  let preload: ReturnType<typeof load> | undefined
  let opening = false
  function ready() {
    return (preload ??= load().catch((error: unknown) => {
      preload = undefined
      throw error
    }))
  }
  async function open() {
    if (opening) return
    opening = true
    trigger.setAttribute("aria-busy", "true")
    try {
      const { mount } = await ready()
      const restoreFocus = document.activeElement === trigger
      unsubscribe()
      mount(host, true)
      trigger.remove()
      if (restoreFocus && document.activeElement === document.body)
        host.querySelector<HTMLButtonElement>('[data-slot="select-trigger"]')?.focus()
    } catch (error) {
      opening = false
      trigger.removeAttribute("aria-busy")
      report(error)
    }
  }
  for (const event of ["pointerenter", "pointerdown", "focus"] as const)
    trigger.addEventListener(event, () => void ready().catch(report), { passive: true })
  trigger.addEventListener("click", open)
  trigger.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    event.preventDefault()
    void open()
  })
}
