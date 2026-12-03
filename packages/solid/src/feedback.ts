import { createComponent, createContext, createSignal, useContext } from "solid-js"
import { dynamic, type JSX } from "@solidjs/web"
import { Button } from "@ui-sdk/solid/button"

export function createFeedbackBehavior(host: {
  allowed(value: string): boolean
  submit(value: string): Promise<void> | void
}) {
  const [status, setStatus] = createSignal<"idle" | "pending" | "sent" | "error">("idle")
  const available = (value: string) => status() !== "pending" && host.allowed(value)
  return {
    status,
    available,
    async send(value: string) {
      if (!available(value)) return false
      setStatus("pending")
      try {
        await host.submit(value)
        setStatus("sent")
        return true
      } catch {
        setStatus("error")
        return false
      }
    },
  }
}

type Behavior = ReturnType<typeof createFeedbackBehavior>
const Current = createContext<Behavior>()

function Root(props: { behavior: Behavior; label: string; children: JSX.Element }) {
  return createComponent(Current, {
    get value() {
      return props.behavior
    },
    get children() {
      return dynamic(() => "fieldset" as const)({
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
      return !state.available(props.value)
    },
    onClick: () => state.send(props.value),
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
