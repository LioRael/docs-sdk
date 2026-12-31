"use client"

import {
  createContext,
  createElement,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { Button } from "@ui-sdk/react/button"
import { type FeedbackStatus, type createFeedbackBehavior } from "@docs-sdk-dev/web/feedback"

type FeedbackBehavior = ReturnType<typeof createFeedbackBehavior>
const Current = createContext<FeedbackBehavior | null>(null)

function useFeedback() {
  const behavior = useContext(Current)
  if (!behavior) throw new Error("Wrap the feedback control in Feedback.Root.")
  return {
    behavior,
    status: useSyncExternalStore(behavior.subscribe, behavior.status, () => "idle" as const),
  }
}

export function FeedbackRoot({
  behavior,
  label,
  children,
}: {
  behavior: FeedbackBehavior
  label: ReactNode
  children: ReactNode
}) {
  return createElement(
    Current,
    { value: behavior },
    createElement(
      "fieldset",
      { "data-docs-feedback": "" },
      createElement("legend", null, label),
      children,
    ),
  )
}

export function FeedbackTrigger({ value, children }: { value: string; children: ReactNode }) {
  const { behavior, status } = useFeedback()
  return createElement(
    Button,
    {
      disabled: status === "pending" || !behavior.available(value),
      focusableWhenDisabled: behavior.answer() === value,
      ...{ "data-docs-feedback-answer": behavior.answer() === value ? "" : undefined },
      onClick: () => behavior.send(value),
    },
    children,
  )
}

export function FeedbackRetry({ children }: { children: ReactNode }) {
  const { behavior, status } = useFeedback()
  if (status !== "error" || !behavior.canRetry()) return null
  return createElement(
    Button,
    {
      onClick: (event) => {
        event.currentTarget
          .closest("fieldset")
          ?.querySelector<HTMLElement>("[data-docs-feedback-answer]")
          ?.focus({ preventScroll: true })
        return behavior.retry()
      },
    },
    children,
  )
}

export function FeedbackStatusRegion({
  children,
}: {
  children(status: FeedbackStatus): ReactNode
}) {
  const { status } = useFeedback()
  return createElement("output", { "aria-live": "polite" }, children(status))
}
