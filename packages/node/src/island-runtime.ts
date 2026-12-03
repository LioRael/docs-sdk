import type { ComponentFramework } from "@docs-sdk-dev/core"

/**
 * Mount runtimes, one per framework. Each imports its framework from the project, which installs it; this package
 * depends on none of them. Each mounts a component with the compiled children an island received, kept as live DOM
 * nodes in one element, and returns its unmount.
 */
export const islandRuntimes: Record<ComponentFramework, string> = {
  solid: `import { createComponent, mergeProps, render } from "@solidjs/web"
import { createSignal } from "solid-js"
export function mount(Component, props, nodes, host) {
  const [values, setValues] = createSignal(props)
  const input = mergeProps(values, { children: nodes.length ? nodes : undefined })
  const dispose = render(() => createComponent(Component, input), host)
  return Object.assign(dispose, { update: value => setValues(() => value) })
}
`,
  react: `import { createElement, useLayoutEffect, useRef } from "react"
import { createRoot } from "react-dom/client"
function Children({ nodes, inline }) {
  const ref = useRef(null)
  useLayoutEffect(() => { ref.current?.replaceChildren(...nodes) }, [])
  return createElement(inline ? "span" : "div", { ref, "data-docs-children-root": "", style: { display: "contents" } })
}
export function mount(Component, props, nodes, host, inline) {
  const root = createRoot(host)
  const update = input => root.render(createElement(Component, input, nodes.length ? createElement(Children, { nodes, inline }) : undefined))
  update(props)
  return Object.assign(() => queueMicrotask(() => root.unmount()), { update })
}
`,
  // The children are the default slot.
  vue: `import { createApp, h, onMounted, ref, shallowRef } from "vue"
const Children = {
  props: ["nodes", "inline"],
  setup(props) {
    const root = ref(null)
    onMounted(() => { root.value?.replaceChildren(...props.nodes) })
    return () => h(props.inline ? "span" : "div", { ref: root, "data-docs-children-root": "", style: { display: "contents" } })
  },
}
export function mount(Component, props, nodes, host, inline) {
  const current = shallowRef(props)
  const app = createApp({ render: () => h(Component, current.value, nodes.length ? { default: () => h(Children, { nodes, inline }) } : undefined) })
  app.mount(host)
  return Object.assign(() => app.unmount(), { update: input => { current.value = input } })
}
`,
  // The children are the \`children\` snippet, which a component renders with {@render children?.()}.
  svelte: `import { createRawSnippet, mount as mountComponent, unmount } from "svelte"
import { writable, fromStore } from "svelte/store"
export function mount(Component, props, nodes, host, inline) {
  const tag = inline ? "span" : "div"
  const children = nodes.length ? createRawSnippet(() => ({
    render: () => "<" + tag + ' data-docs-children-root="" style="display: contents"></' + tag + ">",
    setup(element) { element.replaceChildren(...nodes) },
  })) : undefined
  const state = writable(props)
  const current = fromStore(state)
  const reactiveProps = {}
  for (const key of Object.keys(props)) Object.defineProperty(reactiveProps, key, { enumerable: true, get: () => current.current[key] })
  if (children) reactiveProps.children = children
  const component = mountComponent(Component, { target: host, props: reactiveProps })
  return Object.assign(() => { void unmount(component) }, { update: state.set })
}
`,
}
