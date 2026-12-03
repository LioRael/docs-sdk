import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { resourceProvider } from "@docs-sdk-dev/core/resources"
import { viteBuildProfile } from "@docs-sdk-dev/site/build-profile"

const publishedResources = resourceProvider({
  id: "framework-preview",
  sources: [
    {
      id: "example:framework-resource-preview",
      context: {},
      source: "content/examples/_components/framework/publication-resource.ts",
    },
  ],
  targets: [],
  steps: [],
  buildProfiles: [
    viteBuildProfile({
      id: "framework-browser-preview",
      version: "1",
      kind: "example",
      match: {},
      preview: () => ({
        markdown:
          "This resource reads the current publication manifest to report its schema version and document count.",
      }),
    }),
  ],
})

export default defineExtension({
  id: "docs-sdk-official/framework-preview",
  version: "1.0.0",
  providers: [publishedResources],
})
