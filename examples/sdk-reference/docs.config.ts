import { defineSource, inlineSource } from "@docs-sdk-dev/core/sources"
import { defineConfig } from "@docs-sdk-dev/site/config"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { inlineCode, type EntityInput } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import type { SdkExport } from "@docs-sdk-dev/typescript"
import captured from "./content/sources/site-config.json" with { type: "json" }

const source = "content/sources/site-config.json"
const prefix = "symbol:sdk/site-config/"
const exportsSource = defineSource({
  sourceId: "site-config-exports",
  implementationRevision: "1",
  inputs: [source],
  cache: { version: "1", inputs: "context" },
  async load({ read }) {
    const file = await read(source)
    // This editable recipe consumes its own typed capture. The artifact records the capture as well as the upstream declarations.
    const exports = JSON.parse(file.text) as EntityInput<SdkExport>[]
    return {
      facts: exports.map((entity) => ({
        ...entity,
        provenance: [
          ...entity.provenance,
          { source, revision: file.revision, symbol: entity.data.name },
        ],
      })),
    }
  },
})

const template = defineTemplate<undefined>({
  id: "site-config",
  source,
  sections: captured
    .filter((entity) => entity.type === "symbol" && entity.id.startsWith(prefix))
    .map(({ id, data }) => ({
      id: data.name.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase(),
      title: data.name,
      build: () => ({
        source,
        derivedFrom: [id],
        markdown: [
          `Export ${inlineCode(data.name)}.`,
          ["```typescript", data.declaration, "```"].join("\n"),
        ].join("\n\n"),
      }),
    })),
})

export default defineConfig({
  site: { title: "SDK configuration reference" },
  sources: [exportsSource],
  collections: [
    defineCollection({
      id: "site-config",
      scope: "sdk",
      template,
      from: inlineSource([{ id: "site-config", title: "Site configuration API", data: undefined }]),
    }),
  ],
})
