import { createComponent, createEffect, createSignal } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/solid/progress"
import {
  createReadingPreferences,
  createReadingProgressBehavior,
  observeReadingProgress,
  readingProgressValue,
} from "@docs-sdk-dev/web/reading"

export { createReadingPreferences, observeReadingProgress }
export { createReadingProgressBehavior }

type PreferenceProps = {
  behavior: ReturnType<typeof createReadingPreferences>
  label: string
  name: string
  placeholder?: string
  optionLabel?(value: string): string
}
function Preference(props: PreferenceProps) {
  const [revision, setRevision] = createSignal(0)
  const changed = () => setRevision((value) => value + 1)
  createEffect(
    () => [props.behavior, props.name] as const,
    ([behavior, name]) => behavior.subscribe(name, changed),
  )
  const current = () => {
    revision()
    return props.behavior.current(props.name)
  }
  const available = (value: string) => {
    revision()
    return props.behavior.available(props.name, value)
  }
  const choose = (value: string) => {
    if (!props.behavior.select(props.name, value)) return false
    changed()
    return true
  }
  const choices = () => props.behavior.choices(props.name)
  const disabled = () => !choices().some(available)
  const optionLabel = (value: string) => props.optionLabel?.(value) ?? value
  const [select, setSelect] = createSignal<typeof import("@ui-sdk/solid/select")>()
  // The Solid Select entry evaluates browser-only code when imported by plain Node.
  createEffect(
    () => true,
    () => {
      let active = true
      void import("@ui-sdk/solid/select").then(
        (components) => {
          if (active) setSelect(components)
        },
        () => undefined,
      )
      return () => {
        active = false
      }
    },
  )
  const renderSelect = (components: typeof import("@ui-sdk/solid/select")) => {
    const { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger } = components
    const renderControl = () =>
      createComponent(Select<string>, {
        get value() {
          return current() ?? null
        },
        get disabled() {
          return disabled()
        },
        onValueChange(next, details) {
          if (next === null || !choose(next)) details.cancel()
        },
        get children() {
          return [
            createComponent(SelectLabel, {
              get children() {
                return props.label
              },
            }),
            createComponent(SelectTrigger, {
              get children() {
                const value = current()
                return value === undefined ? props.placeholder : optionLabel(value)
              },
            }),
            createComponent(SelectContent, {
              ...{ "data-docs-select-options": "" },
              get children() {
                return choices().map((value) =>
                  createComponent(SelectItem<string>, {
                    value,
                    get disabled() {
                      return !available(value)
                    },
                    get children() {
                      return optionLabel(value)
                    },
                  }),
                )
              },
            }),
          ]
        },
      })
    return dynamic(() => "div" as const)({
      ...{ "data-docs-reading-control": "" },
      get children() {
        return renderControl()
      },
    })
  }
  const renderNative = () =>
    dynamic(() => "label" as const)({
      ...{ "data-docs-reading-control": "" },
      get children() {
        return [
          props.label,
          dynamic(() => "select" as const)({
            get disabled() {
              return disabled()
            },
            onChange: (event) => choose(event.currentTarget.value),
            get children() {
              return [
                current() === undefined &&
                  dynamic(() => "option" as const)({
                    value: "",
                    disabled: true,
                    selected: true,
                    get children() {
                      return props.placeholder ?? ""
                    },
                  }),
                ...choices().map((value) =>
                  dynamic(() => "option" as const)({
                    value,
                    get disabled() {
                      return !available(value)
                    },
                    get selected() {
                      return current() === value
                    },
                    get children() {
                      return optionLabel(value)
                    },
                  }),
                ),
              ]
            },
          }),
        ]
      },
    })
  return dynamic(() => {
    const staticComponents = select()
    return staticComponents ? () => renderSelect(staticComponents) : renderNative
  })({})
}

function Mode(props: Omit<PreferenceProps, "name">) {
  return Preference({
    get behavior() {
      return props.behavior
    },
    name: "mode",
    get label() {
      return props.label
    },
    get placeholder() {
      return props.placeholder
    },
    get optionLabel() {
      return props.optionLabel
    },
  })
}

function ReadingProgress(props: {
  value?: number | null
  label: string
  children?: JSX.Element
  article?: HTMLElement
  viewport?: HTMLElement
  storageKey?: string
}) {
  const [root, setRoot] = createSignal<HTMLElement>()
  const [progress, setProgress] = createSignal<number>()
  createEffect(
    () => [root(), props.value, props.article, props.viewport, props.storageKey] as const,
    ([element, value, article, viewport, storageKey]) => {
      if (!element || value !== undefined) return
      const behavior = createReadingProgressBehavior(element, setProgress, {
        article: () => article,
        viewport: () => viewport,
        storageKey,
      })
      return behavior.destroy
    },
  )
  return createComponent(Progress, {
    "data-docs-reading-progress": "",
    ref: setRoot,
    get value() {
      return readingProgressValue(props.value === undefined ? progress() : props.value)
    },
    get children() {
      return [
        createComponent(ProgressLabel, {
          get children() {
            return props.label
          },
        }),
        props.children ?? [
          createComponent(ProgressValue, {}),
          createComponent(ProgressTrack, {
            get children() {
              return createComponent(ProgressIndicator, {})
            },
          }),
        ],
      ]
    },
  })
}

export const Reading = { Progress: ReadingProgress, Mode, Preference }
