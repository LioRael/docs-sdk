<script setup lang="ts">
defineProps<{ text: string }>()
</script>

<template>
  <span class="tally-label">{{ text }}</span>
</template>
