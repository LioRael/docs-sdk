import { defineConfig } from "@docs-sdk-dev/site/config"
import {
  defineCollection,
  defineTemplate,
  inlineCode,
  type ContentProvider,
  type EntityInput,
} from "@docs-sdk-dev/core"
import type { SdkExport } from "@docs-sdk-dev/typescript"

const source = "content/sources/site-config.json"
const prefix = "symbol:sdk/site-config/"
const provider: ContentProvider = {
  id: "site-config-exports",
  revision: "1",
  inputs: [source],
  async collect(read) {
    const file = await read(source)
    // This editable recipe consumes its own typed capture. The artifact records the capture as well as the upstream declarations.
    const exports: EntityInput<SdkExport>[] = JSON.parse(file.text)
    return {
      entities: exports.map((entity) => ({
        ...entity,
        provenance: [
          ...entity.provenance,
          { source, revision: file.revision, symbol: entity.data.name },
        ],
      })),
    }
  },
}

export default defineConfig({
  site: { title: "SDK configuration reference" },
  providers: [provider],
  collections: (_read, entities) => {
    const exports = entities.filter(
      (entity) => entity.type === "symbol" && entity.id.startsWith(prefix),
    ) as EntityInput<SdkExport>[]
    const template = defineTemplate<undefined>({
      id: "site-config",
      source,
      sections: exports.map((entity) => ({
        id: entity.data.name.replace(/([a-z])([A-Z])/g, "$1-$2").toLowerCase(),
        title: entity.data.name,
        build: () => ({
          source,
          derivedFrom: [entity.id],
          markdown: [
            `Export ${inlineCode(entity.data.name)}.`,
            ["```typescript", entity.data.declaration, "```"].join("\n"),
          ].join("\n\n"),
        }),
      })),
    })
    return [
      defineCollection({
        id: "site-config",
        scope: "sdk",
        template,
        load: () => [{ id: "site-config", title: "Site configuration API", data: undefined }],
      }),
    ]
  },
})
