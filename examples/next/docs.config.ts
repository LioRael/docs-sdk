import { defineComponent, defineConfig } from "@docs-sdk-dev/next/config"
import { defineCollection, defineTemplate, value } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { defineContext } from "@docs-sdk-dev/core/context"

const runtime = { id: "runtime", default: "node", values: ["node", "bun"] }
const example = defineTemplate({ id: "live-commands", source: "docs.config.ts", sections: [{ id: "body", build() {
  return [content.tabs({ bind: value.bind(value.context("runtime")), items: [
    { value: "node", label: "Node", content: content.code("node verify.mjs", "sh") },
    { value: "bun", label: "Bun", content: content.code("bun verify.mjs", "sh") },
  ] }), content.dynamic(({ context }) => content.group([
    content.paragraph(context.get("runtime") === "node" ? "Node reads the configuration." : "Bun reads the configuration."),
  ]))]
} }] })

export default defineConfig({
  site: { title: "Docs SDK integration" },
  context: defineContext({ keys: [runtime], preferences: [runtime], grants: {
    Tabs: { read: ["runtime"], write: ["runtime"] }, Dynamic: { read: ["runtime"] },
  } }),
  collections: [defineCollection({ id: "runtime-guide", scope: "guide", source: "docs.config.ts", template: example,
    load: () => [{ id: "runtime", title: "Runtime guide", data: {} }] })],
  redirects: [{ from: "/old-start/", to: "/guide/start/" }],
  components: [defineComponent({ name: "Counter", activation: "interaction", web: "site/counter.ts",
    markdown: () => "Press the counter to increase its displayed value." }),
    defineComponent({ name: "VueCounter", activation: "interaction", web: "site/vue-counter.vue", framework: "vue",
      markdown: () => "The Vue counter updates after each press." }),
    defineComponent({ name: "SvelteCounter", activation: "interaction", web: "site/svelte-counter.svelte", framework: "svelte",
      markdown: () => "The Svelte counter updates after each press." })],
})
