import { inlineSource } from "@docs-sdk-dev/core/sources";
import { defineContext } from "@docs-sdk-dev/core/context"
import { resourceSource } from "@docs-sdk-dev/core/resources"
import { viteBuildProfile } from "@docs-sdk-dev/site/build-profile"
import { defineComponent, defineExample, schema, source } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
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
const variants = defineExample({id:"counter/basic", markdown:"Counter example.", variants: examples.map(asset => ({
  when: {framework: asset.example.framework ?? "solid"}, source: source.module(asset.example.source,{export: "Counter"}),
  execution: {framework: asset.example.framework ?? "solid"}, markdown: "Portable variant for " + (asset.example.framework ?? "solid") + ".",
}))})
export default defineConfig({
  sources: [resourceSource({id:"interactive",sources:[{id:"example:published",context:{packageManager:"npm"},source:"site/profile-example.ts"}],
    targets:[{id:"example:published",context:{packageManager:"bun"}}],
    steps:[{id:"bun-command",kind:"example",version:"1",from:{packageManager:"npm"},to:{packageManager:"bun"},transform:text=>text.replaceAll("npm install","bun add")}],
    buildProfiles:[viteBuildProfile({id:"preview",kind:"example",version:"1",match:{},inputs:["site/profile-example.css"],
      preview: input=>({markdown:"Portable " + input.context.packageManager + " example."})})],
  })],
  components: [defineComponent({name: "Choice", web: source.module("site/choices.tsx", {export:"Choice"}), props: {field:{type:"string", required:true}}, markdown: ({props}) => String(props.field)}),
    ...["Command","LockedCommand"].map(name => defineComponent({name, web: source.module("site/choices.tsx", {export:"Command"}), markdown: () => "Install dependencies."})), defineComponent({name: "Dial", framework: "react", web: source.module("site/bindings.tsx", {export: "Dial"}), props: {value: {type: "number"}}, markdown: ({props}) => "Dial " + props.value}),
    ...readers.map(reader => defineComponent({...reader, props: {radius: {type: "number"}}, markdown: ({props}) => reader.name + " fallback " + props.radius}))],
  examples: [variants, defineExample({id:"platform-demo", markdown:"Platform demo.", variants:[
    {when:{platform:"browser"}, source:source.module("site/react.tsx",{export:"Counter"}), execution:{framework:"react"}, markdown:"Browser preview."},
    {when:{platform:"desktop"}, source:source.module("site/vue.vue",{export:"Counter"}), execution:{framework:"vue"}, markdown:"Desktop preview."},
  ]}), defineExample({id:"sparse", markdown:"Sparse example.",variants:[
    {when:{framework:"react",styling:"css"}, source:source.module("site/react.tsx",{export:"Counter"}), execution:{framework:"react"}},
    {when:{framework:"solid"}, source:source.module("site/solid.tsx",{export:"Counter"}), execution:{framework:"solid"}},
  ]}), ...examples, defineExample({id: "controlled", source: source.module("site/react.tsx", {export: "Counter"}), execution: {framework: "react"},
    markdown: "Portable controlled counter.", propsSchema: schema.object({label: schema.string()}), initialProps: {label: "First"} })],
  dimensions: {
    framework: { kind: "preference", values: ["react", "solid", "vue", "svelte"], default: "react", contextKey: "framework" },
    packageManager: { kind: "preference", values: ["npm", "pnpm", "yarn", "bun"], default: "npm", contextKey: "packageManager" },
  },
  context: defineContext({ keys: [{id:"platform",default:"browser",values:["browser","desktop"]}, {id: "radius", default: 8}, {id:"framework",default:"react", values:["react","solid","vue","svelte"]}, {id:"packageManager",default:"npm",values:["npm","pnpm","yarn","bun"]}], grants: {
    Choice: {read: ["framework","packageManager","platform"], write:["framework","packageManager","platform"]},
    Command: {read:["framework","packageManager"]}, LockedCommand: {read:["framework","packageManager"], scope: {values: {framework:"vue"}, locked:["framework"]}},
    ...Object.fromEntries(examples.map(({example}) =>
    [example.id, {read: ["radius"], ...(example.id === "react-counter" && {write: ["radius"]})}])),
    ...Object.fromEntries(readers.map(reader => [reader.name, {read: ["radius"]}])), Dial: {read: ["radius"], write: ["radius"]} } }),
  collections: [{id:"compare",scope:"reference",from: inlineSource(() => [{id:"compare",title:"Compare",data:{}}]),template:{id:"compare",source:"docs.config.ts",
    sections:[{id:"previews",build:()=>[content.example("counter/basic"), ...content.scope({context:{framework:"vue"},locked:["framework"],children:[content.example("counter/basic")]})]}]}}, {id: "variants", scope:"reference", from: inlineSource(() => [{id:"variants",title:"Template variants",data:{}}]),
    template: {id:"variants",source:"docs.config.ts",sections:[{id:"preview",build: () => content.example("counter/basic")}]}}, {
    id: "examples", scope: "reference",
    from: inlineSource(() => [{ id: "counters", title: "Generated counters", data: {} }]),
    template: { id: "examples", source: "docs.config.ts", sections: [{ id: "counters", build: () => templateExamples }] },
  }],
})
