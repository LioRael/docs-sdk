import { createElement, useEffect, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { AppearancePicker } from "@docs-sdk-dev/react/appearance"
import { readClientLabels } from "@docs-sdk-dev/web/client-labels"
import { createSelectWidthTransition } from "./select-width.ts"
import { preference, prefer } from "./preference.ts"

export function mount(host: HTMLElement, defaultOpen: boolean) {
  const labels = readClientLabels()
  const names = { system: labels.systemTheme, light: labels.lightTheme, dark: labels.darkTheme }
  const width = createSelectWidthTransition()
  function subscribe(update: () => void) {
    return preference.subscribe(() => {
      const trigger = host.querySelector<HTMLElement>('[data-slot="select-trigger"]')
      if (trigger) width.change([trigger], update)
      else update()
    })
  }
  function Picker() {
    useEffect(() => width.dispose, [])
    const current = useSyncExternalStore(subscribe, () => preference.get().value)
    return createElement(AppearancePicker, {
      label: labels.appearance,
      labels: names,
      current,
      select: prefer,
      defaultOpen,
    })
  }
  createRoot(host).render(createElement(Picker))
}
