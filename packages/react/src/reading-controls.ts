"use client"

import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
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
import {
  createReadingPreferences,
  observeDocumentReadingProgress,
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
  return createElement(
    "label",
    null,
    label,
    createElement(
      "select",
      {
        value: value ?? "",
        disabled: !choices.some((choice) => behavior.available(name, choice)),
        onChange: (event: ChangeEvent<HTMLSelectElement>) => {
          if (behavior.select(name, event.currentTarget.value)) setSelection((key) => key + 1)
        },
      },
      value === undefined && createElement("option", { value: "", disabled: true }, placeholder),
      choices.map((choice) =>
        createElement(
          "option",
          { key: choice, value: choice, disabled: !behavior.available(name, choice) },
          optionLabel?.(choice) ?? choice,
        ),
      ),
    ),
  )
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
    disabled?: boolean
  } = {},
) {
  const [progress, setProgress] = useState<number>()
  const { article, viewport, disabled } = options
  useEffect(() => {
    const root = marker.current
    if (!root || disabled) return
    const lifetime = new AbortController()
    observeDocumentReadingProgress(root, setProgress, {
      signal: lifetime.signal,
      article: () => article?.current ?? undefined,
      viewport: () => viewport?.current ?? undefined,
    })
    return () => lifetime.abort()
  }, [marker, article, viewport, disabled])
  return progress
}

export function ReadingProgress({
  value,
  label,
  children,
  article,
  viewport,
}: {
  value?: number | null
  label: ReactNode
  children?: ReactNode
  article?: ElementRef
  viewport?: ElementRef
}) {
  const ref = useRef<HTMLDivElement>(null)
  const progress = useReadingProgress(ref, { article, viewport, disabled: value !== undefined })
  return createElement(
    Progress,
    {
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
