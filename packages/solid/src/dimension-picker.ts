import { createComponent, createEffect, createMemo, createSignal, Show, untrack } from "solid-js"
import type { JSX } from "@solidjs/web"
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectList,
  SelectItem,
} from "@ui-sdk/solid/select"
import {
  contextDimensionChoices,
  createDimensionBehavior,
  createDimensionSelectModel,
  editionSelectChoices,
  navigateToEdition,
  type DimensionSelectChoice,
} from "@docs-sdk-dev/web/dimension"
import { englishEditionText, type EditionSwitcher, type EditionText } from "@docs-sdk-dev/core"
import { type Manifest } from "@docs-sdk-dev/reader"
import type { ContextController } from "@docs-sdk-dev/core/context"
import { DimensionSwitcher } from "./context.js"
import { mountDimensionControl } from "./dimension-control.js"

export {
  createDimensionBehavior,
  createDimensionSelectModel,
  editionSelectChoices,
  navigateToEdition,
  type DimensionSelectChoice,
} from "@docs-sdk-dev/web/dimension"
export { DimensionSwitcher } from "./context.js"

interface DimensionSelectAppearance {
  leading?: JSX.Element
  popup?: Pick<Parameters<typeof SelectContent>[0], "class" | "sideOffset" | "alignItemWithTrigger">
  defaultOpen?: boolean
}

export function DimensionSelect(
  props: DimensionSelectAppearance & {
    label: string
    choices: readonly DimensionSelectChoice[]
    select(value: string): void
  },
) {
  const model = createMemo(() => createDimensionSelectModel(props.choices))
  return createComponent(Select<string>, {
    get items() {
      return model().items
    },
    get value() {
      return model().value
    },
    get defaultOpen() {
      return props.defaultOpen
    },
    onValueChange: (value) => untrack(() => model().select(value, props.select.bind(props))),
    get children() {
      return [
        createComponent(SelectTrigger, {
          ...{ "data-docs-select-trigger": "" },
          get "aria-label"() {
            return props.label
          },
          get children() {
            return [props.leading, createComponent(SelectValue, {})]
          },
        }),
        createComponent(SelectContent, {
          ...{ "data-docs-select-options": "" },
          get class() {
            return props.popup?.class
          },
          get sideOffset() {
            return props.popup?.sideOffset
          },
          get alignItemWithTrigger() {
            return props.popup?.alignItemWithTrigger
          },
          get children() {
            return createComponent(SelectList, {})
          },
        }),
      ]
    },
  })
}

export function DimensionPicker(
  props: DimensionSelectAppearance & {
    dimension: EditionSwitcher
    label: string
    text?: EditionText
    navigate(route: string): void
  },
) {
  return createComponent(DimensionSelect, {
    get leading() {
      return props.leading
    },
    get popup() {
      return props.popup
    },
    get defaultOpen() {
      return props.defaultOpen
    },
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

export function DocumentDimensionPicker(props: {
  behavior: ReturnType<typeof createDimensionBehavior>
  document: Manifest["documents"][number]
  dimension: string
  label?: string
  text?: EditionText
  navigate(route: string): void
}) {
  const [revision, setRevision] = createSignal(untrack(() => props.behavior.revision()))
  createEffect(
    () => props.behavior,
    (behavior) => {
      setRevision(behavior.revision())
      return behavior.subscribe(() => setRevision(behavior.revision()))
    },
  )
  const choices = createMemo(() => {
    revision()
    return props.behavior.pickerChoices(props.document, props.dimension, props.text)
  })
  return Show({
    get when() {
      return choices().length > 0
    },
    get children() {
      return createComponent(DimensionSelect, {
        get label() {
          return props.label ?? (props.text ?? englishEditionText).dimension(props.dimension)
        },
        get choices() {
          return choices()
        },
        select(value) {
          untrack(() =>
            props.behavior.select(
              props.document,
              props.dimension,
              value,
              props.navigate.bind(props),
            ),
          )
        },
      })
    },
  })
}

export function ContextDimensionPicker(props: {
  context: ContextController
  name: string
  label: string
  valueLabel?(value: string): string
}) {
  const [value, setValue] = createSignal(untrack(() => props.context.get(props.name)))
  createEffect(
    () => [props.context, props.name] as const,
    ([context, name]) => {
      setValue(context.get(name))
      return context.subscribe(name, setValue)
    },
  )
  const choices = createMemo(() =>
    contextDimensionChoices(props.context, props.name, value(), props.valueLabel),
  )
  return Show({
    get when() {
      return choices().length > 0
    },
    get children() {
      return createComponent(DimensionSelect, {
        get label() {
          return props.label
        },
        get choices() {
          return choices()
        },
        select(value) {
          props.context.set(props.name, value)
        },
      })
    },
  })
}

export const DimensionSelectParts: {
  Root: typeof Select
  Trigger: typeof SelectTrigger
  Value: typeof SelectValue
  Content: typeof SelectContent
  Options: typeof SelectList
  Option: typeof SelectItem
} = {
  Root: Select,
  Trigger: SelectTrigger,
  Value: SelectValue,
  Content: SelectContent,
  Options: SelectList,
  Option: SelectItem,
}

export const Dimension: {
  Picker: typeof DimensionPicker
  Select: typeof DimensionSelect
  DocumentPicker: typeof DocumentDimensionPicker
  ContextPicker: typeof ContextDimensionPicker
  Switcher: typeof DimensionSwitcher
  Parts: typeof DimensionSelectParts
} = {
  Picker: DimensionPicker,
  Select: DimensionSelect,
  DocumentPicker: DocumentDimensionPicker,
  ContextPicker: ContextDimensionPicker,
  Switcher: DimensionSwitcher,
  Parts: DimensionSelectParts,
}

/** Activate a server-rendered preference control using the host's current reading. */
export function mountDimensionPreference(
  host: HTMLElement,
  {
    label,
    choices,
    select,
    subscribe,
  }: {
    label: string
    choices(): readonly DimensionSelectChoice[]
    select(value: string): void
    subscribe(refresh: () => void, signal: AbortSignal): void
  },
  signal: AbortSignal,
) {
  mountDimensionControl(
    host,
    {
      choices,
      subscribe,
      control: (current) =>
        createComponent(DimensionSelect, {
          label,
          get choices() {
            return current()
          },
          select,
        }),
    },
    signal,
  )
}
