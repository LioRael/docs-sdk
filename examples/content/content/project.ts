import { registerCollection } from "@docs-sdk-dev/cli"
import { defineCollection, defineTemplate, type ContentProvider, type EntityInput, type ReadSource } from "@docs-sdk-dev/core"
import { composeView, projectContent } from "@docs-sdk-dev/core/content"
import { document, extensions, helpContributions, helpReader } from "../src/help.js"

// Run the default Site against this example with docs build --root examples/content.
export const providers: ContentProvider[] = [{ id: "help", revision: "2",
  inputs: ["content/sources/sessions.openapi.json", "content/sources/auth/en.md", "content/sources/auth/zh.md", "content/sources/help.json"],
  async collect(read) {
  const spec = await read("content/sources/sessions.openapi.json")
  return { entities: await helpContributions(undefined, read),
    assets: [{ path: "downloads/sessions.openapi.json", bytes: new TextEncoder().encode(spec.text) }] }
} }]
export const collections = (_read: ReadSource, entities: readonly EntityInput[]) => {
  const reader = helpReader(entities)
  const template = defineTemplate({
    id: "help", source: "content/project.ts", sections: [{
      id: "instructions", build() {
        const view = composeView({ id: "guide/en", document, context: { locale: "en" } }, reader, extensions)
        return { markdown: projectContent(view.content).markdown, derivedFrom: view.dependencies.map(read => read.entity) }
      },
    }],
  })
  return {
    guide: registerCollection(defineCollection({ id: "guide", scope: "guide", template,
      load: () => [{ id: "help", title: "Sign in", dimensions: { locale: "en" }, data: {} }],
    })),
  }
}
