<script>
import { defineComponent, h, onUnmounted, ref } from "vue"
export const Counter = defineComponent({
  setup() {
    const value = ref(0)
    onUnmounted(() => window.dispatchEvent(new Event("disposed-vue")))
    return () => h("button", { onClick: () => value.value++ }, "vue " + value.value)
  },
})
export default defineComponent({})
</script>
<template><p>Wrong Vue export</p></template>
