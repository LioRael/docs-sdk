import { createSignal } from "solid-js"
import type { ExampleControls } from "@docs-sdk-dev/core"
import { createPlaygroundStore, type PlaygroundValue } from "@docs-sdk-dev/web/playground"

export function createPlaygroundBehavior(controls: () => ExampleControls | undefined) {
  const store = createPlaygroundStore(controls)
  const [values, setValues] = createSignal(store.values())
  return {
    values,
    set(name: string, value: PlaygroundValue) {
      const accepted = store.set(name, value)
      if (accepted) setValues(store.values())
      return accepted
    },
    reset() {
      store.reset()
      setValues(store.values())
    },
  }
}
