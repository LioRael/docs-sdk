import { createComponent, createEffect, createMemo, createSignal } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import { Toggle, ToggleGroup } from "@ui-sdk/solid/toggle"
import {
  appearanceIcons,
  appearanceLabels,
  appearanceValues,
  createAppearance,
  type ThemeSwitcherOptions,
} from "@docs-sdk-dev/web/appearance"

export function ThemeSwitcher(props: ThemeSwitcherOptions<JSX.Element>): JSX.Element {
  const preference = createMemo(() => props.preference ?? createAppearance(props.defaultAppearance))
  const [appearance, setAppearance] = createSignal(preference().initialState.value)
  createEffect(preference, (current) => {
    const unsubscribe = current.subscribe((state) => setAppearance(state.value))
    const detach = props.preference ? undefined : current.applyTo(document.documentElement)
    setAppearance(current.get().value)
    return () => {
      unsubscribe()
      detach?.()
    }
  })
  const labels = () => props.labels ?? appearanceLabels
  return createComponent(ToggleGroup, {
    "data-docs-appearance-options": "",
    get "aria-label"() {
      return props.label ?? "Appearance"
    },
    get value() {
      return [appearance()]
    },
    deselectable: false,
    onValueChange: (values: string[]) => {
      preference().select(values[0])
    },
    get children() {
      return appearanceValues.map((option) =>
        createComponent(Toggle, {
          value: option,
          get "aria-label"() {
            return labels()[option]
          },
          get title() {
            return labels()[option]
          },
          get children() {
            return props.renderOption
              ? props.renderOption(option)
              : dynamic(() => "svg" as const)({
                  width: 16,
                  height: 16,
                  viewBox: "0 0 24 24",
                  fill: "none",
                  stroke: "currentColor",
                  "stroke-width": 2,
                  "stroke-linejoin": "round",
                  "stroke-linecap": "round",
                  "aria-hidden": "true",
                  children: dynamic(() => "path" as const)({ d: appearanceIcons[option] }),
                })
          },
        }),
      )
    },
  })
}
