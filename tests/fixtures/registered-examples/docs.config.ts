import { defineExample, schema, source } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

const examples = (["solid", "react", "vue", "svelte"] as const).map(framework => defineExample({
  id: framework + "-counter",
  source: source.module("site/" + framework + (framework === "vue" || framework === "svelte" ? "." + framework : ".tsx"), { export: "Counter" }),
  execution: { framework }, context: { packageManager: "bun" },
  markdown: "Portable **" + framework + "** counter.",
}))

const templateExamples = examples.map(asset => asset.example.framework === "react"
  ? defineExample({ id: asset.example.id, source: source.module(asset.example.source, { export: "GeneratedCounter" }),
    execution: { framework: "react" }, markdown: asset.markdown!, context: asset.example.context })
  : asset)

export default defineConfig({
  examples: [...examples, defineExample({id: "controlled", source: source.module("site/react.tsx", {export: "Counter"}), execution: {framework: "react"},
    markdown: "Portable controlled counter.", propsSchema: schema.object({label: schema.string()}), initialProps: {label: "First"} })],
  site: {context: { keys: [{id: "radius", default: 8}], grants: Object.fromEntries(examples.map(({example}) =>
    [example.id, {read: ["radius"], ...(example.id === "react-counter" && {write: ["radius"]})}])) }},
  collections: [{
    id: "examples", scope: "reference",
    load: () => [{ id: "counters", title: "Generated counters", data: {} }],
    template: { id: "examples", source: "docs.config.ts", sections: [{ id: "counters", build: () => templateExamples }] },
  }],
})
