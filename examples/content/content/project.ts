import { registerCollection } from "@docs-sdk-dev/cli"
import { defineCollection, defineTemplate } from "@docs-sdk-dev/core"
import { composeView, projectContent } from "@docs-sdk-dev/core/content"
import { document, extensions, helpContributions, helpReader } from "../src/help.js"

// Run the default Site against this example with docs build --root examples/content.
export const entities = await helpContributions()
const reader = helpReader(entities)
const template = defineTemplate({
  id: "help", source: "content/project.ts", sections: [{
    id: "instructions", build() {
      const view = composeView({ id: "guide/en", document, context: { locale: "en" } }, reader, extensions)
      return { markdown: projectContent(view.content).markdown, derivedFrom: view.dependencies.map(read => read.entity) }
    },
  }],
})
export const collections = () => ({
  guide: registerCollection(defineCollection({ id: "guide", scope: "guide", template,
    load: () => [{ id: "help", title: "Sign in", dimensions: { locale: "en" }, data: {} }],
  })),
})
