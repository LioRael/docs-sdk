import { createSignal, onCleanup } from "solid-js"
import type { ExampleControls } from "@docs-sdk-dev/core"
import { createPlaygroundStore, type PlaygroundValue } from "@docs-sdk-dev/web/playground"

export function createPlaygroundBehavior(
  controls: () => ExampleControls | undefined,
  shared?: ReturnType<typeof createPlaygroundStore>,
) {
  const store = shared ?? createPlaygroundStore(controls)
  const [values, setValues] = createSignal(store.values())
  if (shared) onCleanup(shared.subscribe(() => setValues(shared.values())))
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

export type PreviewSlotProps = import("@docs-sdk-dev/web/playground").PreviewSlotProps<
  import("@solidjs/web").JSX.Element
>
export type PreviewSlots = import("@docs-sdk-dev/web/playground").PreviewSlots<
  import("@solidjs/web").JSX.Element
>
