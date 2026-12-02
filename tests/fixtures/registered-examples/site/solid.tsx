import { createSignal, onCleanup } from "solid-js"

export default function Decoy() { return <p>Wrong Solid export</p> }
export function Counter() {
  const [value, setValue] = createSignal(0)
  onCleanup(() => window.dispatchEvent(new Event("disposed-solid")))
  return <button onClick={() => setValue(value() + 1)}>solid {value()}</button>
}
