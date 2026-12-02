import { onCleanup } from "solid-js"
export function Button() {
  onCleanup(() => window.dispatchEvent(new Event("dispose-button-solid")))
  return <button>Solid button</button>
}
