/** @jsxImportSource @solidjs/web */
import { createSignal } from "solid-js"

export default function SolidCounter() {
  const [count, setCount] = createSignal(0)
  return <button onClick={() => setCount((current) => current + 1)}>Solid count {count()}</button>
}
