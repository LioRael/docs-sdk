<script>
import { defineComponent, h, onUnmounted, ref } from "vue"
export const Counter = defineComponent({
  props: ["docsContext"],
  setup(props) {
    const radius = ref(props.docsContext?.get("radius"))
    if (props.docsContext) onUnmounted(props.docsContext.subscribe("radius", next => radius.value = next))
    const value = ref(0)
    onUnmounted(() => window.dispatchEvent(new Event("disposed-vue")))
    return () => h("div", [h("output", "vue radius " + radius.value), h("button", { onClick: () => value.value++ }, "vue " + value.value)])
  },
})
export default defineComponent({})
</script>
<template><p>Wrong Vue export</p></template>
