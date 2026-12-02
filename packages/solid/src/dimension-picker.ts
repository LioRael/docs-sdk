import { createComponent } from "solid-js"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectList } from "@ui-sdk/solid/select"
import type { EditionSwitcher } from "@docs-sdk-dev/core/reader"

export function DimensionPicker(props: { dimension: EditionSwitcher; label: string; navigate(route: string): void }) {
  return createComponent(Select<string>, {
    get items() { return props.dimension.choices.map(choice => ({ value: choice.value, disabled: !choice.route,
      label: choice.via === "fallback" ? choice.value + " → " + choice.fallback : choice.value })) },
    get value() { return props.dimension.choices.find(choice => choice.current)?.value },
    onValueChange(value) {
      const choice = props.dimension.choices.find(item => item.value === value)
      if (choice?.route) props.navigate(choice.route)
    },
    get children() { return [
      createComponent(SelectTrigger, { get "aria-label"() { return props.label }, get children() { return createComponent(SelectValue, {}) } }),
      createComponent(SelectContent, { get children() { return createComponent(SelectList, {}) } }),
    ] },
  })
}
