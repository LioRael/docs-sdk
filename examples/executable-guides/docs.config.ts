import { defineExample, source } from "@docs-sdk-dev/core"
import { defineContext } from "@docs-sdk-dev/core/context"
import { defineConfig } from "@docs-sdk-dev/site/config"

const frameworks = ["solid", "react"] as const

export default defineConfig({
  dimensions: {
    framework: {
      kind: "preference",
      values: frameworks,
      contextKey: "framework",
      default: "solid",
    },
  },
  context: defineContext({
    keys: [{ id: "framework", default: "solid", values: frameworks, url: true }],
  }),
  examples: [
    defineExample({
      id: "audience-tabs",
      markdown: "Choose Reader to browse the guide or Author to edit a source page.",
      variants: frameworks.map((framework) => ({
        when: { framework },
        execution: { framework },
        source: source.module(`site/audience.${framework}.tsx`, { export: "default" }),
      })),
    }),
  ],
})
