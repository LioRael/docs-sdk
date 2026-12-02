import { Button } from "@ui-sdk/solid/button"
import { createSignal } from "solid-js"
export default function SolidButton() {
  const [count, setCount] = createSignal(0)
  return <Button onClick={() => setCount(count() + 1)}>Solid count {count()}</Button>
}
