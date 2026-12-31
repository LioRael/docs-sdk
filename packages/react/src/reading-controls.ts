"use client"

import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from "react"
import {
  Progress,
  ProgressIndicator,
  ProgressLabel,
  ProgressTrack,
  ProgressValue,
} from "@ui-sdk/react/progress"
import { Select, SelectContent, SelectItem, SelectLabel, SelectTrigger } from "@ui-sdk/react/select"
import {
  createReadingPreferences,
  createReadingProgressBehavior,
  readingProgressValue,
} from "@docs-sdk-dev/web/reading"

interface PreferenceProps {
  behavior: ReturnType<typeof createReadingPreferences>
  label: ReactNode
  name: string
  placeholder?: string
  optionLabel?(value: string): ReactNode
}

export function ReadingPreference({
  behavior,
  label,
  name,
  placeholder,
  optionLabel,
}: PreferenceProps) {
  const subscribe = useCallback(
    (notify: () => void) => behavior.subscribe(name, notify),
    [behavior, name],
  )
  const snapshot = useCallback(() => behavior.current(name), [behavior, name])
  const value = useSyncExternalStore(subscribe, snapshot, snapshot)
  const [, setSelection] = useState(0)
  const choices = behavior.choices(name)
  const control = createElement(
    Select<string>,
    {
      value: value ?? null,
      disabled: !choices.some((choice) => behavior.available(name, choice)),
      onValueChange(next: string | null, details: { cancel(): void }) {
        if (next === null || !behavior.select(name, next)) details.cancel()
        else setSelection((key) => key + 1)
      },
    },
    createElement(SelectLabel, null, label),
    createElement(
      SelectTrigger,
      null,
      value === undefined ? placeholder : (optionLabel?.(value) ?? value),
    ),
    createElement(
      SelectContent,
      { align: "start", ...{ "data-docs-select-options": "" } },
      choices.map((choice) =>
        createElement(
          SelectItem<string>,
          { key: choice, value: choice, disabled: !behavior.available(name, choice) },
          optionLabel?.(choice) ?? choice,
        ),
      ),
    ),
  )
  return createElement("div", { "data-docs-reading-control": "" }, control)
}

export function ReadingMode(props: Omit<PreferenceProps, "name">) {
  return createElement(ReadingPreference, { ...props, name: "mode" })
}

type ElementRef = RefObject<HTMLElement | null>

export function useReadingProgress(
  marker: ElementRef,
  options: {
    article?: ElementRef
    viewport?: ElementRef
    storageKey?: string
    disabled?: boolean
  } = {},
) {
  const [progress, setProgress] = useState<number>()
  const { article, viewport, disabled, storageKey } = options
  useEffect(() => {
    const root = marker.current
    if (!root || disabled) return
    const behavior = createReadingProgressBehavior(root, setProgress, {
      article: () => article?.current ?? undefined,
      viewport: () => viewport?.current ?? undefined,
      storageKey,
    })
    return behavior.destroy
  }, [marker, article, viewport, disabled, storageKey])
  return progress
}

export function ReadingProgress({
  value,
  label,
  children,
  article,
  viewport,
  storageKey,
}: {
  value?: number | null
  label: ReactNode
  children?: ReactNode
  article?: ElementRef
  viewport?: ElementRef
  storageKey?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const progress = useReadingProgress(ref, {
    article,
    viewport,
    storageKey,
    disabled: value !== undefined,
  })
  return createElement(
    Progress,
    {
      ...{ "data-docs-reading-progress": "" },
      ref,
      value: readingProgressValue(value === undefined ? progress : value),
    },
    createElement(ProgressLabel, null, label),
    children ?? [
      createElement(ProgressValue, { key: "value" }),
      createElement(ProgressTrack, { key: "track" }, createElement(ProgressIndicator)),
    ],
  )
}
