// @ts-check
import { createElement, useLayoutEffect, useRef } from "react"
import { createRoot } from "react-dom/client"

/** @param {{ nodes: Node[], inline: boolean }} props */
function Children({ nodes, inline }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null))
  useLayoutEffect(() => {
    ref.current?.replaceChildren(...nodes)
  }, [nodes])
  return createElement(inline ? "span" : "div", {
    ref,
    "data-docs-children-root": "",
    style: { display: "contents" },
  })
}

/** @type {import("@docs-sdk-dev/web/island-adapter").ComponentIslandRuntime["mount"]} */
export function mount(component, props, nodes, host, inline) {
  const Component = /** @type {import("react").ComponentType<Record<string, unknown>>} */ (
    component
  )
  const root = createRoot(host)
  const children = nodes.length ? createElement(Children, { nodes, inline }) : undefined
  const update = (/** @type {Record<string, unknown>} */ input) =>
    root.render(createElement(Component, input, children))
  update(props)
  return Object.assign(() => queueMicrotask(() => root.unmount()), { update })
}
