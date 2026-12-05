import { appearanceIcons, appearanceValues } from "@docs-sdk-dev/web/appearance"
import { readClientLabels } from "@docs-sdk-dev/web/internal/labels-runtime"
import { preference } from "./preference.ts"

export function mountAppearanceEntry(host: HTMLElement, report: (error: unknown) => void) {
  const selector = 'button[data-slot="toggle"]'
  const labels = readClientLabels()
  const options = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }
  const group = document.createElement("div")
  group.dataset.slot = "toggle-group"
  group.setAttribute("role", "group")
  group.setAttribute("aria-label", labels.appearance)
  const buttons = appearanceValues.map((value) => {
    const button = document.createElement("button")
    button.type = "button"
    button.dataset.slot = "toggle"
    button.title = options[value]
    button.setAttribute("aria-label", options[value])
    const ns = "http://www.w3.org/2000/svg"
    const icon = document.createElementNS(ns, "svg")
    const path = document.createElementNS(ns, "path")
    const attributes = {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    }
    for (const [name, value] of Object.entries(attributes)) icon.setAttribute(name, value)
    path.setAttribute("d", appearanceIcons[value])
    icon.append(path)
    button.append(icon)
    return button
  })
  group.append(...buttons)
  host.append(group)

  const sync = () => {
    const current = preference.get().value
    buttons.forEach((button, index) => {
      const selected = appearanceValues[index] === current
      button.setAttribute("aria-pressed", String(selected))
      button.tabIndex = selected ? 0 : -1
    })
  }
  const unsubscribe = preference.subscribe(sync)
  sync()
  host.hidden = false

  const controller = new AbortController()
  const { signal } = controller
  let loading: Promise<void> | undefined
  const activate = () =>
    (loading ??= import("./appearance.tsx")
      .then(({ mount }) => {
        const focus = buttons.findIndex((button) => button === document.activeElement)
        controller.abort()
        unsubscribe()
        mount(host)
        if (focus !== -1) host.querySelectorAll<HTMLButtonElement>(selector)[focus]?.focus()
      })
      .catch((error) => {
        loading = undefined
        report(error)
      }))

  host.addEventListener("focusin", () => void activate(), { signal })
  host.addEventListener("pointerenter", () => void activate(), { passive: true, signal })
  // A press remains effective if the pointer reaches and clicks the control before the SDK mounts.
  host.addEventListener(
    "click",
    (event) => {
      const index = buttons.findIndex(
        (button) => event.target instanceof Node && button.contains(event.target),
      )
      if (index !== -1) preference.select(appearanceValues[index])
    },
    { signal },
  )
  host.addEventListener(
    "keydown",
    (event) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key))
        return
      event.preventDefault()
      void activate().then(() => {
        if (
          signal.aborted &&
          document.activeElement instanceof HTMLElement &&
          host.contains(document.activeElement)
        )
          document.activeElement.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: event.key,
              bubbles: true,
              cancelable: true,
            }),
          )
      })
    },
    { signal },
  )
}
