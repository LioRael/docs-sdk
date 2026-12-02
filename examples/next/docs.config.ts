import { defineComponent, defineConfig } from "@docs-sdk-dev/next/config"

export default defineConfig({
  site: { title: "Docs SDK integration" },
  components: [defineComponent({ name: "Counter", activation: "interaction", web: "site/counter.ts",
    markdown: () => "Press the counter to increase its displayed value." })],
})
