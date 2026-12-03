import { createComponent } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/solid/progress"
import { readingContext, type ReadingPreferences } from "@docs-sdk-dev/core/reader"
import type { Context } from "@docs-sdk-dev/core"

export function createReadingPreferences(
  policy: ReadingPreferences,
  host: {
    read(): Context
    change?(name: string, value: string): void
    allowed?(name: string, value: string): boolean
  },
) {
  const choices = (name: string) => (Object.hasOwn(policy, name) ? policy[name]!.values : [])
  const available = (name: string, value: string) =>
    !!host.change && choices(name).includes(value) && (host.allowed?.(name, value) ?? true)
  return {
    choices,
    available,
    current(name: string) {
      if (!Object.hasOwn(policy, name)) return undefined
      const value = host.read()[name]
      if (value !== undefined && !choices(name).includes(value)) return undefined
      return readingContext(
        { [name]: policy[name]! },
        value === undefined ? {} : { [name]: value },
      )[name]
    },
    select(name: string, value: string) {
      if (!available(name, value)) return false
      host.change!(name, value)
      return true
    },
  }
}

type PreferenceProps = {
  behavior: ReturnType<typeof createReadingPreferences>
  label: string
  name: string
  placeholder?: string
  optionLabel?(value: string): string
}
function Preference(props: PreferenceProps) {
  return dynamic(() => "label" as const)({
    get children() {
      return [
        props.label,
        dynamic(() => "select" as const)({
          get disabled() {
            return !props.behavior
              .choices(props.name)
              .some((value) => props.behavior.available(props.name, value))
          },
          onChange: (event) => {
            props.behavior.select(props.name, event.currentTarget.value)
          },
          get children() {
            return [
              props.behavior.current(props.name) === undefined &&
                dynamic(() => "option" as const)({
                  value: "",
                  disabled: true,
                  selected: true,
                  children: props.placeholder ?? "",
                }),
              ...props.behavior.choices(props.name).map((value) =>
                dynamic(() => "option" as const)({
                  value,
                  get disabled() {
                    return !props.behavior.available(props.name, value)
                  },
                  get selected() {
                    return props.behavior.current(props.name) === value
                  },
                  get children() {
                    return props.optionLabel?.(value) ?? value
                  },
                }),
              ),
            ]
          },
        }),
      ]
    },
  })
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

function ReadingProgress(props: { value?: number; label: string; children?: JSX.Element }) {
  return createComponent(Progress, {
    get value() {
      return typeof props.value === "number" && Number.isFinite(props.value)
        ? Math.max(0, Math.min(100, props.value))
        : null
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

/** Measure a document relative to the host's scroll surface. The subscription belongs to the supplied lifetime. */
export function observeReadingProgress(
  article: HTMLElement,
  notify: (percent: number) => void,
  options: { signal: AbortSignal; viewport?: HTMLElement },
) {
  const win = article.ownerDocument.defaultView
  if (!win || options.signal.aborted) return
  const { viewport, signal } = options
  const target = viewport ?? win
  let frame: number | undefined
  let last: number | undefined
  function update() {
    frame = undefined
    const box = article.getBoundingClientRect()
    const top = viewport ? viewport.getBoundingClientRect().top + viewport.clientTop : 0
    const height = viewport ? viewport.clientHeight : win!.innerHeight
    const percent =
      box.height <= height
        ? box.bottom <= top + height
          ? 100
          : 0
        : Math.round(Math.max(0, Math.min(1, (top - box.top) / (box.height - height))) * 100)
    if (percent !== last) {
      last = percent
      notify(percent)
    }
  }
  function schedule() {
    frame ??= win!.requestAnimationFrame(update)
  }
  target.addEventListener("scroll", schedule, { passive: true, signal })
  win.addEventListener("resize", schedule, { signal })
  const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule)
  observer?.observe(article)
  if (viewport) observer?.observe(viewport)
  signal.addEventListener(
    "abort",
    () => {
      observer?.disconnect()
      if (frame !== undefined) win.cancelAnimationFrame(frame)
    },
    { once: true },
  )
  update()
}
export const Reading = { Progress: ReadingProgress, Mode, Preference }
