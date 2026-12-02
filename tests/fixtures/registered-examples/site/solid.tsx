import { createSignal, onCleanup } from "solid-js"

export default function Decoy() { return <p>Wrong Solid export</p> }
export function Counter(props: {docsContext?: import("@docs-sdk-dev/core/context").ContextController} = {}) {
  const [radius, setRadius] = createSignal(props.docsContext?.get("radius"))
  if (props.docsContext) onCleanup(props.docsContext.subscribe("radius", next => setRadius(() => next)))
  const [value, setValue] = createSignal(0)
  onCleanup(() => window.dispatchEvent(new Event("disposed-solid")))
  return <><output>solid radius {String(radius())}</output><button onClick={() => setValue(value() + 1)}>solid {value()}</button></>
}
