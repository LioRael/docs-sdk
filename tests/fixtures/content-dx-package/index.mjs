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
  views: [{
    id: "release-notes",
    title,
    route: "/guide/release-notes/",
    content: [{ markdown: "Includes the extension's published release summary." }],
  }],
})
