// @ts-check
import { createRawSnippet, mount as mountComponent, unmount } from "svelte"
import { fromStore, writable } from "svelte/store"

/** @type {import("@docs-sdk-dev/web/island-adapter").ComponentIslandRuntime["mount"]} */
export function mount(component, props, nodes, host, inline) {
  const Component = /** @type {import("svelte").Component<Record<string, unknown>>} */ (component)
  const tag = inline ? "span" : "div"
  const children = nodes.length
    ? createRawSnippet(() => ({
        render: () =>
          "<" + tag + ' data-docs-children-root="" style="display: contents"></' + tag + ">",
        setup(element) {
          element.replaceChildren(...nodes)
        },
      }))
    : undefined
  const state = writable(props)
  const current = fromStore(state)
  /** @type {Record<string, unknown>} */
  const reactiveProps = {}
  for (const key of Object.keys(props))
    Object.defineProperty(reactiveProps, key, {
      enumerable: true,
      get: () => current.current[key],
    })
  if (children) reactiveProps.children = children
  // Svelte types a component's exports as `any`; the runtime only passes them back to unmount.
  const instance = /** @type {Record<string, unknown>} */ (
    mountComponent(Component, { target: host, props: reactiveProps })
  )
  return Object.assign(
    () => {
      void unmount(instance)
    },
    { update: state.set },
  )
}
