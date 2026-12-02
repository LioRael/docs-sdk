import { createSignal } from "solid-js"
import type { ExampleControls } from "@docs-sdk-dev/core"

type Value = string | number | boolean | undefined
function accepts(control: ExampleControls["props"][number], value: Value) {
  if (value === undefined) return true
  switch (control.kind) {
    case "select": return typeof value === "string" && control.options?.includes(value)
    case "number": return typeof value === "number" && Number.isFinite(value)
    case "boolean": return typeof value === "boolean"
    default: return typeof value === "string"
  }
}

export function createPlaygroundBehavior(controls: () => ExampleControls | undefined) {
  const initial = () => Object.fromEntries((controls()?.props ?? []).map(control => [control.name, control.value])) as Record<string, Value>
  const [values, setValues] = createSignal(initial())
  return {
    values,
    set(name: string, value: Value) {
      const control = controls()?.props.find(control => control.name === name)
      if (!control || !accepts(control, value)) return false
      setValues(current => ({ ...current, [name]: value }))
      return true
    },
    reset() { setValues(initial()) },
  }
}
