import { defineComponent, source } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export const notes = ({ title }) => defineExtension({
  id: "notes",
  version: "1.0.0",
  components: [defineComponent({
    name: "ReleaseCounter",
    framework: "react",
    activation: "interaction",
    web: source.packageModule("@docs-dx/notes/client"),
    markdown: () => "Portable release counter.",
  })],
  pages: [{
    id: "release-notes",
    scope: "views",
    title,
    placementRoute: "/guide/release-notes/",
    parts: [{ markdown: "Includes the extension's published release summary." }],
  }],
})
