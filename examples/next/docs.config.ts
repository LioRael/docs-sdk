import { defineComponent, defineConfig } from "@docs-sdk-dev/next/config"

export default defineConfig({
  site: { title: "Docs SDK integration" },
  redirects: [{ from: "/old-start/", to: "/guide/start/" }],
  components: [defineComponent({ name: "Counter", activation: "interaction", web: "site/counter.ts",
    markdown: () => "Press the counter to increase its displayed value." })],
})
