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

/** Produce an additional, copyable usage file. Never edit the captured source. */
export function playgroundUsage(
  controls: ExampleControls,
  values: Readonly<Record<string, PlaygroundValue>>,
  importFrom: string,
) {
  const name = controls.export
  if (!importFrom.trim() || !/^[A-Z][\w$]*$|^default$/.test(name)) return
  const tag = name === "default" ? "Example" : name
  const props: string[] = []
  for (const [key, value] of Object.entries({ ...controls.fixed, ...values })) {
    if (!/^[a-zA-Z_$][\w$-]*$/.test(key) || ["ref", "key", "__proto__"].includes(key)) return
    if (value === undefined) continue
    if (
      typeof value === "number"
        ? !Number.isFinite(value)
        : !["boolean", "string"].includes(typeof value)
    )
      return
    props.push(key + "={" + (Object.is(value, -0) ? "-0" : JSON.stringify(value)) + "}")
  }
  const binding = name === "default" ? tag : "{ " + tag + " }"
  const wrapper = tag === "Demo" ? "PreviewDemo" : "Demo"
  return (
    "import " +
    binding +
    " from " +
    JSON.stringify(importFrom) +
    "\n\nexport default function " +
    wrapper +
    "() {\n  return <" +
    [tag, ...props].join(" ") +
    " />\n}\n"
  )
}

/** Create once per page. Incompatible schemas never share a store. */
export function createPlaygroundGroup() {
  const stores = new Map<string, ReturnType<typeof createPlaygroundStore>>()
  return (group: string, controls: ExampleControls) => {
    const key = JSON.stringify([
      group,
      controls.props.map(({ name, kind, options, value }) => [name, kind, options, value]),
    ])
    let store = stores.get(key)
    if (!store) {
      store = createPlaygroundStore(() => controls)
      stores.set(key, store)
    }
    return store
  }
}
