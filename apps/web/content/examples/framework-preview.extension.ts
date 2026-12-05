import { resourcePreview } from "@docs-sdk-dev/site/build-profile"

export default resourcePreview({
  id: "framework-preview",
  sources: [
    {
      id: "example:framework-resource-preview",
      context: {},
      source: "content/examples/_components/framework/publication-resource.ts",
    },
  ],
  profile: { id: "framework-browser-preview", version: "1" },
  messages: "content/examples/framework-preview.data.json",
})
