import { defineClaim, defineCollection, extendTemplate } from "@docs-sdk-dev/core/authoring"
import { type SourceContext } from "@docs-sdk-dev/core/sources"
import { defineSource, discover, examples, githubReleases } from "@docs-sdk-dev/core/sources"
import { apiTemplate, openapi } from "@docs-sdk-dev/openapi"
import { componentTemplate, components } from "@docs-sdk-dev/typescript"

const frameworks = ["solid", "react"] as const
const demos = examples({ root: "site", discover: frameworks.map(framework => discover.files({
  pattern: framework + ".tsx", map: ({ file }) => ({ id: framework + "-button", module: file, framework,
    markdown: "Activate the " + framework + " button to increment the count." }),
})) })
const template = extendTemplate(componentTemplate(), {
  source: "docs.config.ts",
  sections: [{ id: "examples", title: "Examples", build: ({ data }) => data.component.name === "Button"
    ? [{markdown:"Button previews use its onClick callback.", derivedFrom:[data.ids.props.onClick!, ...frameworks.map(key => "example:"+key+"-button")]},
      ...frameworks.map(key => ({ markdown: "", exampleRef: key + "-button" }))] : null }],
})
// Each edition captures its published TypeScript entry. Facts and generated pages share the edition.
const entries = (["v1", "v2"] as const).map(version => ({
  dimensions: { version, framework: "solid" },
  source: components({ entry: "library/" + version + "/index.ts", select: ["Button", "Dialog", "Select"],
    props: { Button: ["onClick"], Dialog: ["children"], Select: ["children"] } }),
}))
type ComponentData = NonNullable<Awaited<ReturnType<ReturnType<typeof components>["load"]>>["records"][number]["data"]>
async function editions(context: SourceContext) {
  const groups = await Promise.all(entries.map(async ({ source, dimensions }) => {
    const records = (await context.readSource!(source, { scope: context.scope })).records ?? []
    return records.map(record => ({ ...record, dimensions,
      entities: record.entities?.map(entity => ({ ...entity, context: dimensions })) }))
  }))
  return groups.flat()
}
export default {
  relations: frameworks.map(framework => ({ source: "example:" + framework + "-button", type: "demonstrates",
    target: "component:ui/button", provenance: [{ source: "site/" + framework + ".tsx" }] })),
  contractRules: [defineClaim({id:"button-action-optional",ref:"prop:ui/button#onClick",assert:{required:false},severity:"warning"})],
  collections: [
    defineCollection({id:"examples", from:demos}),
    defineCollection({ id: "ui", from: defineSource<ComponentData>({ load: async (context) => ({ records: await editions(context) }) }), template }),
    defineCollection({ id: "api", from: openapi("api.json"), template: apiTemplate() }),
    defineCollection({ id: "releases", from: githubReleases({ file: "releases.json" }) }),
  ],
}
