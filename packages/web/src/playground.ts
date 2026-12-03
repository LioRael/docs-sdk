import type { ExampleControls } from "@docs-sdk-dev/core"

export type PlaygroundValue = string | number | boolean | undefined
type Value = PlaygroundValue
function accepts(control: ExampleControls["props"][number], value: Value) {
  if (value === undefined) return true
  switch (control.kind) {
    case "select":
      return typeof value === "string" && control.options?.includes(value)
    case "number":
      return typeof value === "number" && Number.isFinite(value)
    case "boolean":
      return typeof value === "boolean"
    default:
      return typeof value === "string"
  }
}

export function createPlaygroundStore(controls: () => ExampleControls | undefined) {
  const initial = () =>
    Object.fromEntries(
      (controls()?.props ?? []).map((control) => [control.name, control.value]),
    ) as Record<string, Value>
  const server = initial()
  let current = server
  const listeners = new Set<() => void>()
  function publish(values: Record<string, Value>) {
    current = values
    for (const listener of listeners) listener()
  }
  return {
    values: () => current,
    serverSnapshot: () => server,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(name: string, value: Value) {
      const control = controls()?.props.find((control) => control.name === name)
      if (!control || !accepts(control, value)) return false
      if (!Object.is(current[name], value)) publish({ ...current, [name]: value })
      return true
    },
    reset() {
      publish(initial())
    },
  }
}
