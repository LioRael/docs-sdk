import {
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
    onClick: () => state.behavior.send(props.value),
    get children() {
      return props.children
    },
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
export const Feedback = { Root, Trigger, Status }
