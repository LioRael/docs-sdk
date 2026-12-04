// @ts-check
import { createSignal } from "solid-js"
import { createComponent, mergeProps, render } from "@solidjs/web"

/** @type {import("@docs-sdk-dev/web/island-adapter").ComponentIslandRuntime["mount"]} */
export function mount(component, props, nodes, host) {
  const Component = /** @type {import("solid-js").Component<Record<string, unknown>>} */ (component)
  const [values, setValues] = createSignal(props)
  const input = mergeProps(() => values(), nodes.length ? { children: nodes } : {})
  const dispose = render(() => createComponent(Component, input), host)
  return Object.assign(dispose, {
    update: (/** @type {Record<string, unknown>} */ value) => setValues(() => value),
  })
}
