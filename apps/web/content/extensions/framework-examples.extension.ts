import { defineExample, schema, source } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"

const directory = "content/examples/_components/framework"
const controls = directory + "/controls.solid.tsx"
const react = directory + "/controls.react.tsx"
const surfaces = directory + "/surfaces.solid.tsx"
const table = directory + "/table.solid.tsx"
const steps = directory + "/steps.solid.tsx"

const examples = [
  [
    "callout",
    "CalloutExample",
    "A note titled Keep artifact URLs stable reminds readers to use the manifest's Markdown paths.",
  ],
  ["heading", "HeadingExample", "The heading Published artifacts has a stable section link."],
  ["cards", "CardsExample", "Choose Code Block for one file or Tabs for alternative instructions."],
  [
    "table",
    "TableExample",
    "The manifest resolves document identities and the search index finds sections by text.",
    table,
  ],
  ["type-table", "TypeTableExample", "The signal option accepts an AbortSignal."],
  ["media", "MediaExample", "The figure shows the Docs SDK app icon and its caption."],
  ["file-list", "FileListExample", "Open the content directory to see its source file."],
  [
    "file-tree",
    "FileTreeExample",
    "Expand the content branch or reveal guide.mdx. Activating the file displays its name.",
  ],
  [
    "media-zoom",
    "MediaZoomExample",
    "The labelled preview opens a larger view of the Docs SDK app icon.",
  ],
  [
    "reference-link",
    "ReferenceLinkExample",
    "Open the Code Block guide at /framework/components/code/code-block/.",
  ],
  [
    "reference-preview",
    "ReferencePreviewExample",
    "The excerpt comes from the published Code Block reader artifact.",
  ],
  [
    "api-reference",
    "ApiReferenceExample",
    "GET /manifest.json returns the public publication manifest as JSON.",
  ],
  [
    "api-request",
    "ApiRequestExample",
    "The form reads GET /manifest.json and reports the HTTP status and response text.",
  ],
  [
    "navigation-tree",
    "NavigationTreeExample",
    "The example tree has a Framework branch and links to Code Block and Tabs.",
  ],
  [
    "document-navigation",
    "DocumentNavigationExample",
    "Code Block is the current page, and Tabs is the next page.",
  ],
  ["outline", "OutlineExample", "The outline link points to the Publication manifest heading."],
  [
    "dimension-picker",
    "DimensionPickerExample",
    "The selector switches the example between Solid and React.",
  ],
  [
    "reading-progress",
    "ReadingProgressExample",
    "Scroll the sample article to measure reading progress from 0 to 100.",
  ],
  [
    "reading-preference",
    "ReadingPreferenceExample",
    "Quick mode shows a summary. Detailed mode also shows which artifacts are published.",
  ],
  [
    "appearance",
    "AppearanceExample",
    "Choose System, Light or Dark and inspect the stored appearance preference.",
  ],
  [
    "search-trace",
    "SearchTraceExample",
    "Query the live publication and inspect the status sequence, result count, selected route and search history.",
  ],
  [
    "search",
    "SearchExample",
    "Search loads the published index and finds sections matching the reader's query.",
  ],
  [
    "document",
    "DocumentExample",
    "The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.",
  ],
  [
    "agent-actions",
    "AgentActionsExample",
    "The document action resolves Code Block and denies an unlisted route.",
  ],
].map(([id, name, markdown, file = surfaces]) =>
  defineExample({
    id: "framework-" + id,
    source: source.module(file, { export: name }),
    files: [file],
    execution: { framework: "solid" },
    markdown,
    preload: "intent",
  }),
)

const controlExamples = [
  ["code-group", "CodeGroupExample", "Choose Inspect or Build to read the corresponding command."],
  [
    "package-install",
    "InstallExample",
    "Choose npm or Bun and copy the exact install command for that manager.",
  ],
  [
    "copy",
    "CopyExample",
    "Copy writes https://docs-sdk.dev/ and reports whether the write succeeded.",
  ],
  [
    "accordion",
    "AccordionExample",
    "Expand Capture and Publish independently to compare the two phases.",
  ],
  [
    "feedback",
    "FeedbackExample",
    "Helpful writes to the browser. Reject writes to display error and then retry.",
  ],
].map(([id, name, markdown]) =>
  defineExample({
    id: "framework-" + id,
    source: source.module(controls, { export: name }),
    files: [controls],
    execution: { framework: "solid" },
    markdown,
    preload: "intent",
  }),
)

const variants = [
  [
    "code-block",
    "CodeBlockExample",
    "The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.",
  ],
  [
    "tabs",
    "TabsExample",
    "Reader and Author select different documentation instructions. The status shows the selected value.",
  ],
].map(([id, name, markdown]) =>
  defineExample({
    id: "framework-" + id,
    markdown,
    preload: "intent",
    variants: [
      {
        when: { framework: "solid" },
        source: source.module(controls, { export: name }),
        execution: { framework: "solid" },
      },
      {
        when: { framework: "react" },
        source: source.module(react, { export: name }),
        execution: { framework: "react" },
      },
      {
        when: { framework: "next" },
        source: source.module(react, { export: name }),
        execution: { framework: "react" },
      },
    ],
  }),
)

const stepsPlayground = defineExample({
  id: "framework-steps",
  source: source.module(steps, { export: "StepsExample" }),
  files: [steps],
  execution: { framework: "solid" },
  markdown: "Capture the source inputs first, then publish the documentation artifacts.",
  propsSchema: schema.object({
    start: schema.number(),
    firstTitle: schema.string(),
  }),
  initialProps: { start: 1, firstTitle: "Capture" },
  preload: "intent",
})

const playgroundFile = directory + "/playground.solid.tsx"
const playground = defineExample({
  id: "framework-playground",
  source: source.module(playgroundFile, { export: "PlaygroundExample" }),
  files: [playgroundFile],
  execution: { framework: "solid" },
  markdown: "Edit the link label or switch its destination between Hosts and Components.",
  propsSchema: schema.object({
    label: schema.string(),
    destination: schema.enum(["Hosts", "Components"]),
  }),
  initialProps: { label: "Read the guide", destination: "Hosts" },
  preload: "intent",
})

const variantsWithControls = defineExample({
  id: "framework-variant-playground",
  markdown:
    "The preview links to the framework host guide. Change its label or choose a runtime variant.",
  preload: "intent",
  variants: (["solid", "react", "next"] as const).map((framework) => {
    const file = framework === "solid" ? surfaces : react
    return {
      when: { framework },
      source: source.module(file, { export: "PreviewLabel" }),
      execution: { framework: framework === "solid" ? "solid" : "react" },
      initialProps: { label: "Choose a Web host" },
      controls: {
        source: file,
        export: "PreviewLabel",
        props: [{ name: "label", kind: "string", value: "Choose a Web host" }],
      },
    }
  }),
})

export default defineExtension({
  id: "docs-sdk-official/framework-examples",
  version: "1.0.0",
  examples: [
    ...examples,
    ...controlExamples,
    ...variants,
    stepsPlayground,
    playground,
    variantsWithControls,
  ],
})
