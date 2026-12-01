<script setup lang="ts">
import { ref } from "vue"
import TallyLabel from "./tally-label.vue"

const props = defineProps<{ label: string; start?: number }>()
const count = ref(props.start ?? 0)
</script>

<template>
  <div class="tally">
    <div class="tally-note"><slot /></div>
    <button type="button" @click="count++"><TallyLabel :text="label" />: {{ count }}</button>
  </div>
</template>

<style scoped>
.tally button { font-variant-numeric: tabular-nums; }
</style>
