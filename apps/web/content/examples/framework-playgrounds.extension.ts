import { defineExampleSet } from "@docs-sdk-dev/core/authoring"
import { schema } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { frameworkExampleVariants, frameworkSetup } from "./_shared/setup.js"

// Discovered examples cannot declare editable props, so these previews register their controls here.
const module = (id: string) => ({
  solid: "content/examples/_playgrounds/" + id + ".solid.tsx",
  react: "content/examples/_playgrounds/" + id + ".react.tsx",
})

export default defineExtension({
  id: "docs-sdk-official/framework-playgrounds",
  version: "1.0.0",
  examples: defineExampleSet({
    prefix: "framework-",
    modules: module("framework-steps"),
    ...frameworkExampleVariants,
    defaults: Object.fromEntries(
      Object.entries(frameworkSetup).map(([framework, value]) => [
        framework,
        { ...value, preload: "intent" as const },
      ]),
    ),
    members: {
      steps: {
        preview: { theme: "inherit" },
        export: "StepsExample",
        markdown: "Capture the source inputs first, then publish the documentation artifacts.",
        configure: () => ({
          propsSchema: schema.object({ start: schema.number(), firstTitle: schema.string() }),
          initialProps: { start: 1, firstTitle: "Capture" },
        }),
      },
      playground: {
        preview: { theme: "inherit" },
        export: "PlaygroundExample",
        modules: module("framework-playground"),
        markdown: "Edit the link label or switch its destination between Hosts and Components.",
        configure: ({ file }) => ({
          controls: { source: file, export: "PlaygroundExample", props: [], trace: true },
          propsSchema: schema.object({
            label: schema.string(),
            destination: schema.enum(["Hosts", "Components"]),
          }),
          initialProps: { label: "Read the guide", destination: "Hosts" },
        }),
      },
      "variant-playground": {
        export: "PreviewLabel",
        preview: { tools: true, theme: "inherit" },
        modules: module("framework-variant-playground"),
        markdown:
          "The preview links to the framework host guide. Change its label or select a framework to load the corresponding component.",
        configure: ({ file }) => ({
          preview: {
            importFrom:
              "./" +
              file
                .split("/")
                .at(-1)!
                .replace(/\.tsx$/, ""),
          },
          initialProps: { label: "Choose a Web host" },
          controls: {
            source: file,
            export: "PreviewLabel",
            props: [{ name: "label", kind: "string", value: "Choose a Web host" }],
          },
        }),
      },
    },
  }),
})
