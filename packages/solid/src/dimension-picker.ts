import { createComponent } from "solid-js"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectList } from "@ui-sdk/solid/select"
import type { EditionSwitcher } from "@docs-sdk-dev/core/reader"

export function DimensionSelect(props: {
  label: string
  choices: readonly { value: string; available: boolean; current: boolean; label?: string }[]
  select(value: string): void
}) {
  return createComponent(Select<string>, {
    get items() {
      return props.choices.map((choice) => ({
        value: choice.value,
        disabled: !choice.available,
        label: choice.label ?? choice.value,
      }))
    },
    get value() {
      return props.choices.find((choice) => choice.current)?.value
    },
    onValueChange(value) {
      if (value !== null) props.select(value)
    },
    get children() {
      return [
        createComponent(SelectTrigger, {
          get "aria-label"() {
            return props.label
          },
          get children() {
            return createComponent(SelectValue, {})
          },
        }),
        createComponent(SelectContent, {
          get children() {
            return createComponent(SelectList, {})
          },
        }),
      ]
    },
  })
}

export function DimensionPicker(props: {
  dimension: EditionSwitcher
  label: string
  navigate(route: string): void
}) {
  return createComponent(DimensionSelect, {
    get label() {
      return props.label
    },
    get choices() {
      return props.dimension.choices.map((choice) => ({
        ...choice,
        available: !!choice.route,
        label: choice.via === "fallback" ? choice.value + " → " + choice.fallback : choice.value,
      }))
    },
    select(value) {
      const choice = props.dimension.choices.find((item) => item.value === value)
      if (choice?.route) props.navigate(choice.route)
    },
  })
}
