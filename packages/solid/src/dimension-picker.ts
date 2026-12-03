import { createComponent, createMemo } from "solid-js"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectList } from "@ui-sdk/solid/select"
import {
  createDimensionSelectModel,
  editionSelectChoices,
  navigateToEdition,
  type DimensionSelectChoice,
} from "@docs-sdk-dev/web/dimension"
import type { EditionSwitcher, EditionText } from "@docs-sdk-dev/core/reader"

export function DimensionSelect(props: {
  label: string
  choices: readonly DimensionSelectChoice[]
  select(value: string): void
}) {
  const model = createMemo(() => createDimensionSelectModel(props.choices))
  return createComponent(Select<string>, {
    get items() {
      return model().items
    },
    get value() {
      return model().value
    },
    onValueChange(value) {
      model().select(value, (selected) => props.select(selected))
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
  text?: EditionText
  navigate(route: string): void
}) {
  return createComponent(DimensionSelect, {
    get label() {
      return props.label
    },
    get choices() {
      return editionSelectChoices(props.dimension, props.text)
    },
    select(value) {
      navigateToEdition(props.dimension, value, (route) => props.navigate(route))
    },
  })
}
