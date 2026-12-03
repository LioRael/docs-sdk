import { createComponent, createEffect, createSignal } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from "@ui-sdk/solid/progress"
import { createReadingPreferences, observeDocumentReadingProgress, observeReadingProgress, readingProgressValue } from "@docs-sdk-dev/web/reading"

export { createReadingPreferences, observeReadingProgress }

type PreferenceProps = { behavior: ReturnType<typeof createReadingPreferences>; label: string; name: string; placeholder?: string; optionLabel?(value: string): string }
function Preference(props: PreferenceProps) {
  return dynamic(() => "label" as const)({ get children() { return [props.label, dynamic(() => "select" as const)({
    get disabled() { return !props.behavior.choices(props.name).some(value => props.behavior.available(props.name, value)) },
    onChange: event => { props.behavior.select(props.name, event.currentTarget.value) },
    get children() { return [props.behavior.current(props.name) === undefined && dynamic(() => "option" as const)({
      value: "", disabled: true, selected: true, children: props.placeholder ?? "",
    }), ...props.behavior.choices(props.name).map(value => dynamic(() => "option" as const)({
      value, get disabled() { return !props.behavior.available(props.name, value) },
      get selected() { return props.behavior.current(props.name) === value }, get children() { return props.optionLabel?.(value) ?? value },
    }))] },
  })] } })
}
function Mode(props: Omit<PreferenceProps, "name">) { return Preference({ get behavior() { return props.behavior }, name: "mode", get label() { return props.label }, get placeholder() { return props.placeholder }, get optionLabel() { return props.optionLabel } }) }

function ReadingProgress(props: { value?: number | null; label: string; children?: JSX.Element; article?: HTMLElement; viewport?: HTMLElement }) {
  const [root, setRoot] = createSignal<HTMLElement>()
  const [progress, setProgress] = createSignal<number>()
  createEffect(() => [root(), props.value, props.article, props.viewport] as const, ([element, value, article, viewport]) => {
    if (!element || value !== undefined) return
    const lifetime = new AbortController()
    observeDocumentReadingProgress(element, setProgress, { signal: lifetime.signal,
      article: () => article, viewport: () => viewport,
    })
    return () => lifetime.abort()
  })
  return createComponent(Progress, {
    ref: setRoot,
    get value() { return readingProgressValue(props.value === undefined ? progress() : props.value) },
    get children() { return [createComponent(ProgressLabel, { get children() { return props.label } }),
      props.children ?? [createComponent(ProgressValue, {}), createComponent(ProgressTrack, { get children() { return createComponent(ProgressIndicator, {}) } })]] },
  })
}

export const Reading = { Progress: ReadingProgress, Mode, Preference }
