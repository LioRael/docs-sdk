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

export interface PreviewSlotProps {
  name: string
  children: import("@solidjs/web").JSX.Element
  controls?: ExampleControls
  values(): Readonly<Record<string, PlaygroundValue>>
  set(name: string, value: PlaygroundValue): void
  reset(): void
  files: readonly string[]
  file(): string | undefined
  selectFile(file: string): void
  code(): string | undefined
  view(): string
  selectView(view: "code" | "preview"): void
}
export type PreviewSlots = Partial<
  Record<
    "workspace" | "toolbar" | "preview" | "code" | "controls",
    (props: PreviewSlotProps) => import("@solidjs/web").JSX.Element
  >
>
