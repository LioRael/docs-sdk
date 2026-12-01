import { createSignal } from "solid-js"
import type { JSX } from "@solidjs/web"

export default function Counter(props: { label: string; start?: number; children?: JSX.Element }) {
  const [count, setCount] = createSignal(props.start ?? 0)
  return <div class="counter">
    <div class="counter-note">{props.children}</div>
    <button type="button" onClick={() => setCount(count() + 1)}>{props.label}: {count()}</button>
  </div>
}
