import { createElement, useEffect, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { DimensionSelect } from "@docs-sdk-dev/react/dimension-picker"
import { appearanceIcons, appearanceValues } from "@docs-sdk-dev/web/appearance"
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
    return createElement(DimensionSelect, {
      label: labels.appearance,
      choices: appearanceValues.map((value) => ({
        value,
        label: names[value],
        available: true,
        current: value === current,
      })),
      select: prefer,
      defaultOpen,
      popupClassName: "docs-control-menu docs-control-menu--appearance",
      leading: createElement(
        "svg",
        {
          width: 14,
          height: 14,
          viewBox: "0 0 24 24",
          "aria-hidden": true,
          fill: "none",
          stroke: "currentColor",
          strokeWidth: 2,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "data-docs-appearance-icon": "",
        },
        appearanceValues.map((value) =>
          createElement("path", {
            key: value,
            d: appearanceIcons[value],
            opacity: value === current ? 1 : 0,
          }),
        ),
      ),
    })
  }
  createRoot(host).render(createElement(Picker))
}
