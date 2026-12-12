import { schema, type SchemaOutput } from "@docs-sdk-dev/core"
import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import { dataRecords } from "@docs-sdk-dev/core/sources"
import { defineConfig, publish } from "@docs-sdk-dev/node/config"

const entry = schema.object({
  id: schema.string(),
  title: schema.string(),
  url: schema.string(),
  summary: schema.string(),
  group: schema.string(),
})
const awesome = defineCollection({
  id: "awesome",
  scope: "awesome",
  from: dataRecords({ source: "content/sources/awesome.json" }, entry),
  template: defineTemplate<SchemaOutput<typeof entry>>({
    id: "resource",
    source: "docs.config.ts",
    sections: {
      listing: ({ data }) => `[${data.title}](${data.url}) — ${data.summary}`,
      category: ({ data }) => data.group,
    },
  }),
})

const readme = publish.custom({
  id: "awesome",
  version: "1",
  requires: ["markdown"],
  async deliver(manifest, host) {
    const sections = new Map<string, string[]>()
    for (const { identity } of manifest.documents) {
      if (identity.scope !== "awesome") continue
      const group = host.markdown(identity, "category")?.trim()
      const listing = host.markdown(identity, "listing")?.trim()
      if (!group || !listing) throw Error("Missing listing for " + identity.id)
      const rows = sections.get(group) ?? []
      rows.push("- " + listing)
      sections.set(group, rows)
    }
    const body = [
      "# Awesome UI SDK",
      "A selection from [Awesome UI SDK](https://github.com/LioRael/awesome-ui-sdk).",
      ...Array.from(sections.keys())
        .sort()
        .map((group) => "## " + group + "\n\n" + sections.get(group)!.sort().join("\n")),
    ]
    return { "README.md": body.join("\n\n") + "\n" }
  },
})

export default defineConfig({
  site: { title: "Documentation examples", theme: { navigationPreset: "sidebar" } },
  collections: [awesome],
  publication: { targets: [publish.web(), readme] },
})
