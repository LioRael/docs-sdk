import { createSignal } from "solid-js"
import { dynamic } from "@solidjs/web"

export default function Counter() {
  const [count, setCount] = createSignal(0)
  return dynamic(() => "button" as const)({
    type: "button",
    onClick: () => setCount((value) => value + 1),
    get children() {
      return "Solid count " + count()
    },
  })
}
