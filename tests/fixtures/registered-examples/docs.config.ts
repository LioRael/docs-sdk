import { defineComponent, defineExample, schema, source } from "@docs-sdk-dev/core"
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

const readers = [
  {name: "ReactReading", framework: "react", web: source.module("site/bindings.tsx", {export: "ReactReading"})},
  {name: "SolidReading", framework: "solid", web: "site/solid-reading.tsx"},
  {name: "VueReading", framework: "vue", web: "site/vue-reading.vue"},
  {name: "SvelteReading", framework: "svelte", web: "site/svelte-reading.svelte"},
] as const
export default defineConfig({
  preferences: {framework: {default: "react", values: ["react","solid","vue","svelte"]}, packageManager: {default:"npm", values:["npm","pnpm","yarn","bun"]}},
  components: [defineComponent({name: "Choice", web: source.module("site/choices.tsx", {export:"Choice"}), props: {field:{type:"string", required:true}}, markdown: ({props}) => String(props.field)}),
    ...["Command","LockedCommand"].map(name => defineComponent({name, web: source.module("site/choices.tsx", {export:"Command"}), markdown: () => "Install dependencies."})), defineComponent({name: "Dial", framework: "react", web: source.module("site/bindings.tsx", {export: "Dial"}), props: {value: {type: "number"}}, markdown: ({props}) => "Dial " + props.value}),
    ...readers.map(reader => defineComponent({...reader, props: {radius: {type: "number"}}, markdown: ({props}) => reader.name + " fallback " + props.radius}))],
  examples: [...examples, defineExample({id: "controlled", source: source.module("site/react.tsx", {export: "Counter"}), execution: {framework: "react"},
    markdown: "Portable controlled counter.", propsSchema: schema.object({label: schema.string()}), initialProps: {label: "First"} })],
  site: {context: { keys: [{id: "radius", default: 8}, {id:"framework",default:"react", values:["react","solid","vue","svelte"]}, {id:"packageManager",default:"npm",values:["npm","pnpm","yarn","bun"]}], grants: {
    Choice: {read: ["framework","packageManager"], write:["framework","packageManager"]},
    Command: {read:["framework","packageManager"]}, LockedCommand: {read:["framework","packageManager"], scope: {values: {framework:"vue"}, locked:["framework"]}},
    ...Object.fromEntries(examples.map(({example}) =>
    [example.id, {read: ["radius"], ...(example.id === "react-counter" && {write: ["radius"]})}])),
    ...Object.fromEntries(readers.map(reader => [reader.name, {read: ["radius"]}])), Dial: {read: ["radius"], write: ["radius"]} } }},
  collections: [{
    id: "examples", scope: "reference",
    load: () => [{ id: "counters", title: "Generated counters", data: {} }],
    template: { id: "examples", source: "docs.config.ts", sections: [{ id: "counters", build: () => templateExamples }] },
  }],
})
