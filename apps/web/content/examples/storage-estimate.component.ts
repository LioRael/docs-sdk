import { defineComponent } from "@docs-sdk-dev/core"

export default defineComponent({
  name: "StorageEstimate",
  props: { dailyGB: { type: "number", required: true } },
  markdown: ({ props }) => `For seven daily backups, allocate ${7 * props.dailyGB} GB.`,
  web: "content/examples/_components/storage-estimate.tsx",
  preload: "intent",
  activation: "interaction",
})
