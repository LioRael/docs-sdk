// @ts-check
import { createApp, defineComponent, h, onMounted, ref, shallowRef } from "vue"

/** @type {import("@docs-sdk-dev/web/island-adapter").ComponentIslandRuntime["mount"]} */
export function mount(component, props, nodes, host, inline) {
  const Component = /** @type {import("vue").Component} */ (component)
  const Children = defineComponent({
    setup() {
      const root = ref(/** @type {HTMLElement | null} */ (null))
      onMounted(() => {
        root.value?.replaceChildren(...nodes)
      })
      return () =>
        h(inline ? "span" : "div", {
          ref: root,
          "data-docs-children-root": "",
          style: { display: "contents" },
        })
    },
  })
  const current = shallowRef(props)
  const slots = nodes.length ? { default: () => h(Children) } : undefined
  const app = createApp({ render: () => h(Component, current.value, slots) })
  app.mount(host)
  return Object.assign(() => app.unmount(), {
    update: (/** @type {Record<string, unknown>} */ input) => {
      current.value = input
    },
  })
}
