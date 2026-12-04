import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { content } from "@docs-sdk-dev/core/content"
import { sectionDetail } from "../extensions/reading-persistence.extension.js"

const tabs = (subject: string) =>
  content.tabs({
    bind: sectionDetail,
    items: [
      { value: "Summary", label: "Summary", content: content.paragraph(subject) },
      { value: "Full", label: "Full", content: content.paragraph(subject + " with examples.") },
    ],
  })

export default defineTemplate({
  sections: {
    design: { title: "Design", content: tabs("Design notes") },
    operations: { title: "Operations", content: tabs("Operations notes") },
  },
})
