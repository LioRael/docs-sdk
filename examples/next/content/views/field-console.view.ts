import { defineView } from "@docs-sdk-dev/core/authoring"
import { content } from "@docs-sdk-dev/core/content"

export default defineView({
  id: "field-console",
  scope: "guide",
  title: "Field console",
  route: "/guide/field-console/",
  content: [
    content.group([content.paragraph("The field console records one inspection per station.")]),
  ],
  view: { module: "content/views/field-console.tsx", layout: "custom" },
})
