import {
  Show,
  createComponent,
  createContext,
  createEffect,
  createSignal,
  untrack,
  useContext,
} from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"

import { createFeedbackBehavior } from "@docs-sdk-dev/web/feedback"

export { createFeedbackBehavior }

type Behavior = ReturnType<typeof createFeedbackBehavior>
const Current = createContext<{ behavior: Behavior; status: Behavior["status"] }>()

function Root(props: { behavior: Behavior; label: string; children: JSX.Element }) {
  const [status, setStatus] = createSignal(untrack(() => props.behavior.status()))
  createEffect(
    () => props.behavior,
    (behavior) => {
      setStatus(behavior.status())
      return behavior.subscribe(() => setStatus(behavior.status()))
    },
  )
  return createComponent(Current, {
    get value() {
      return { behavior: props.behavior, status }
    },
    get children() {
      return dynamic(() => "fieldset" as const)({
        "data-docs-feedback": "",
        get children() {
          return [
            dynamic(() => "legend" as const)({
              get children() {
                return props.label
              },
            }),
            props.children,
          ]
        },
      })
    },
  })
}
function Trigger(props: { value: string; children: JSX.Element }) {
  const state = useContext(Current)
  return createComponent(Button, {
    get disabled() {
      return state.status() === "pending" || !state.behavior.available(props.value)
    },
    get focusableWhenDisabled() {
      return state.status() !== "idle" && state.behavior.answer() === props.value
    },
    get "data-docs-feedback-answer"() {
      return state.status() !== "idle" && state.behavior.answer() === props.value ? "" : undefined
    },
    onClick: () => state.behavior.send(props.value),
    get children() {
      return props.children
    },
  })
}
function Retry(props: { children: JSX.Element }) {
  const state = useContext(Current)
  return createComponent(Show, {
    get when() {
      return state.status() === "error" && state.behavior.canRetry()
    },
    children: () =>
      createComponent(Button, {
        onClick: (event) => {
          event.currentTarget
            .closest("fieldset")
            ?.querySelector<HTMLElement>("[data-docs-feedback-answer]")
            ?.focus({ preventScroll: true })
          return state.behavior.retry()
        },
        get children() {
          return props.children
        },
      }),
  })
}
function Status(props: { children(status: ReturnType<Behavior["status"]>): JSX.Element }) {
  const state = useContext(Current)
  return dynamic(() => "output" as const)({
    "aria-live": "polite",
    get children() {
      return props.children(state.status())
    },
  })
}
export const Feedback = { Root, Trigger, Status, Retry }
