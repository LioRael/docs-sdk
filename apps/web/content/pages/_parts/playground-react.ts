import { createElement, useState } from "react"
import { createRoot } from "react-dom/client"
import { Button } from "@ui-sdk/react/button"
import { defineIslandAdapter } from "@docs-sdk-dev/web/island-adapter"

export function ReactCounter() {
  const [count, setCount] = useState(0)
  return createElement(Button, { onClick: () => setCount((n) => n + 1) }, "React · +1 · " + count)
}

export const adapter = defineIslandAdapter<typeof ReactCounter>({
  id: "react-counter",
  mount({ host, module }) {
    const root = createRoot(host)
    root.render(createElement(module))
    return { dispose: () => root.unmount() }
  },
})
