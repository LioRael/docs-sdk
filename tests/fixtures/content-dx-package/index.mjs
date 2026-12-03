import { defineExtension } from "@docs-sdk-dev/core/extensions"

export const notes = ({ title }) => defineExtension({
  id: "notes",
  version: "1.0.0",
  views: [{
    id: "release-notes",
    title,
    route: "/guide/release-notes/",
    content: [{ markdown: "Includes the extension's published release summary." }],
  }],
})
