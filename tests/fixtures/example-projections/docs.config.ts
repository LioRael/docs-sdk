import { inlineSource } from "@docs-sdk-dev/core/sources";
import { defineComponent, defineExample, source } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { defineContext } from "@docs-sdk-dev/core/context"
import { discover, examples } from "@docs-sdk-dev/core/sources"
import type { LiteralBlock } from "@docs-sdk-dev/reader/content-schema"

const semantic = (): readonly LiteralBlock[] => [
  { type: "paragraph", children: [{type:"strong", children:[{type:"text", value:"Prismatic contour"}]}] },
  { type: "codeBlock", language: "sh", value: "draw --contour" },
]
const variant = (framework: "react" | "vue" | "solid", file: string) => ({
  when: {framework}, execution: {framework}, source: source.module("site/" + file, {export:"Counter"}),
})
export default {
  dimensions: { framework: { kind: "preference", values: ["react", "vue", "solid"], default: "react", contextKey: "framework" } },
  context: defineContext({
    keys:[{id:"framework",default:"react",values:["react","vue","solid"]}],
    grants:{Choice:{read:["framework"],write:["framework"]}},
  }),
  collections:[{id:"plates",scope:"reference",from: inlineSource(() => [{id:"plate",title:"Plate",data:{}}]),
    template:{id:"plate",source:"docs.config.ts",sections:[{id:"drawing",build:() => content.example("drawing")}]} }],
  components:[defineComponent({name:"Choice",web:source.module("site/choices.tsx",{export:"Choice"}),
    props:{field:{type:"string",required:true}}, markdown:() => "Choose a framework."})],
  sources:[examples({root:"catalog",discover:[discover.modules({pattern:"**/example.meta.json"})]})],
  examples:[
    defineExample({id:"drawing",projection:{markdown:() => "Inherited **ochre** notes."},variants:[
      {...variant("react","react.tsx"),projection:{semantic}},
      {...variant("vue","vue.vue"),projection:{markdown:() => "Variant **verdigris** notes."}},
      variant("solid","solid.tsx"),
    ]}),
    defineExample({id:"legacy",markdown:"Legacy **sienna** notes.",
      source:source.module("site/react.tsx",{export:"Counter"}),execution:{framework:"react"}}),
  ],
}
