import { Collapsible, CollapsibleTrigger, CollapsiblePanel } from "@ui-sdk/solid/collapsible"
import { createSignal, onCleanup } from "solid-js"
import type { JSX } from "@solidjs/web"

export default function Counter(props: { label: string; start?: number; children?: JSX.Element }) {
  const [count, setCount] = createSignal(props.start ?? 0)
  onCleanup(() => window.dispatchEvent(new Event("counter-disposed")))
  return <div class="counter">
    <div class="counter-note">{props.children}</div>
    <button type="button" onClick={() => setCount(count() + 1)}>{props.label}: {count()}</button>
    <Collapsible><CollapsibleTrigger>Counter settings</CollapsibleTrigger><CollapsiblePanel>Counter options</CollapsiblePanel></Collapsible>
  </div>
}
