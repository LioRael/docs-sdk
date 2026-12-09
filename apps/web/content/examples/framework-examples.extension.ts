import { defineExampleSet } from "@docs-sdk-dev/core/authoring"
import { schema } from "@docs-sdk-dev/core"
import { defineExtension } from "@docs-sdk-dev/core/extensions"
import { hostContexts } from "../contexts/framework.context.ts"

const directory = "content/examples/_components/framework"
const controls = directory + "/controls.solid.tsx"
const reactControls = directory + "/controls.react.tsx"
const surfaces = directory + "/surfaces.solid.tsx"
const reactSurfaces = directory + "/surfaces.react.tsx"
const sharedData = directory + "/surface-data.ts"
const styles = directory + "/demo.css"
const table = directory + "/table.solid.tsx"
const reactTable = directory + "/table.react.tsx"
const steps = directory + "/steps.solid.tsx"

const solidPackages = [
  "solid-js",
  "@solidjs/web",
  "@docs-sdk-dev/solid",
  "@ui-sdk/solid",
  "@ui-sdk/core",
]
const reactPackages = ["react", "react-dom", "@docs-sdk-dev/react", "@ui-sdk/react", "@ui-sdk/core"]
const publicationPackages = ["@docs-sdk-dev/web", "@docs-sdk-dev/reader", "@docs-sdk-dev/core"]

const setupNote =
  ". Use matching Docs SDK workspace or tarball packages if your registry release does not export these entries."

const defaults = {
  solid: {
    execution: { framework: "solid" },
    preload: "intent",
    setup: { environment: "Browser with Solid JSX" + setupNote, packages: solidPackages },
  },
  react: {
    execution: { framework: "react" },
    preload: "intent",
    setup: { environment: "Browser with React JSX" + setupNote, packages: reactPackages },
  },
  next: {
    execution: { framework: "react" },
    preload: "intent",
    setup: {
      environment: "React Client Component in a Next.js App Router project" + setupNote,
      packages: [...reactPackages, "next"],
    },
  },
  one: {
    execution: { framework: "react" },
    preload: "intent",
    setup: {
      environment:
        "React component in a One web route. One provides react and react-dom, so install only the other packages" +
        setupNote,
      packages: reactPackages,
    },
  },
} as const

const shared = {
  prefix: "framework-",
  frameworkAliases: { next: "react", one: "react" },
  contexts: hostContexts,
  defaults,
  sharedFiles: [styles],
}

const publicationDefaults = {
  ...shared,
  defaults: {
    solid: {
      ...defaults.solid,
      setup: { ...defaults.solid.setup, packages: [...solidPackages, ...publicationPackages] },
    },
    react: {
      ...defaults.react,
      setup: { ...defaults.react.setup, packages: [...reactPackages, ...publicationPackages] },
    },
    next: {
      ...defaults.next,
      setup: {
        ...defaults.next.setup,
        packages: [...defaults.next.setup.packages, ...publicationPackages],
      },
    },
    one: {
      ...defaults.one,
      setup: {
        ...defaults.one.setup,
        packages: [...defaults.one.setup.packages, ...publicationPackages],
      },
    },
  },
  sharedFiles: [sharedData, styles],
}

const surfaceMembers = [
  [
    "callout",
    "CalloutExample",
    "A note titled Keep artifact URLs stable reminds readers to use the manifest's Markdown paths.",
  ],
  ["heading", "HeadingExample", "The heading Published artifacts has a stable section link."],
  ["cards", "CardsExample", "Choose Code Block for one file or Tabs for alternative instructions."],

  ["type-table", "TypeTableExample", "The signal option accepts an AbortSignal."],
  ["media", "MediaExample", "The figure shows the Docs SDK app icon and its caption."],
  ["file-list", "FileListExample", "Open the content directory to see its source file."],
  [
    "file-tree",
    "FileTreeExample",
    "Expand the content branch or reveal guide.mdx. Activating the file displays its name.",
  ],
  ["media-zoom", "MediaZoomExample", "Open the Docs SDK cover to inspect it at a larger size."],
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
] as const

const examples = defineExampleSet({
  ...publicationDefaults,
  modules: { solid: surfaces, react: reactSurfaces },
  members: Object.fromEntries(
    surfaceMembers.map(([id, name, markdown]) => [id, { export: name, markdown }]),
  ),
})
const tableExamples = defineExampleSet({
  ...shared,
  modules: { solid: table, react: reactTable },
  members: {
    table: {
      export: "TableExample",
      markdown:
        "The manifest resolves document identities and the search index finds sections by text.",
    },
  },
})

const controlMembers = [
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
] as const

const controlVariants = [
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
] as const

const controlExamples = defineExampleSet({
  ...shared,
  modules: { solid: controls, react: reactControls },
  defaults: {
    solid: {
      ...defaults.solid,
      setup: { ...defaults.solid.setup, packages: [...solidPackages, "@docs-sdk-dev/web"] },
    },
    react: {
      ...defaults.react,
      setup: { ...defaults.react.setup, packages: [...reactPackages, "@docs-sdk-dev/web"] },
    },
    next: {
      ...defaults.next,
      setup: {
        ...defaults.next.setup,
        packages: [...defaults.next.setup.packages, "@docs-sdk-dev/web"],
      },
    },
    one: {
      ...defaults.one,
      setup: {
        ...defaults.one.setup,
        packages: [...defaults.one.setup.packages, "@docs-sdk-dev/web"],
      },
    },
  },
  members: Object.fromEntries(
    [...controlMembers, ...controlVariants].map(([id, name, markdown]) => [
      id,
      { export: name, markdown },
    ]),
  ),
})

const playgrounds = defineExampleSet({
  ...shared,
  modules: { solid: directory + "/playground.solid.tsx", react: reactSurfaces },
  sharedFiles: [],
  defaults: {
    ...defaults,
    solid: { ...defaults.solid, files: [styles] },
    react: { ...publicationDefaults.defaults.react, files: [sharedData, styles] },
    next: { ...publicationDefaults.defaults.next, files: [sharedData, styles] },
    one: { ...publicationDefaults.defaults.one, files: [sharedData, styles] },
  },
  members: {
    steps: {
      export: "StepsExample",
      modules: { solid: steps },
      markdown: "Capture the source inputs first, then publish the documentation artifacts.",
      configure: () => ({
        propsSchema: schema.object({ start: schema.number(), firstTitle: schema.string() }),
        initialProps: { start: 1, firstTitle: "Capture" },
      }),
    },
    playground: {
      export: "PlaygroundExample",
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
  },
})

const readingDensity = defineExampleSet({
  ...shared,
  modules: {
    solid: directory + "/reading-density.solid.tsx",
    react: directory + "/reading-density.react.tsx",
  },
  members: {
    "reading-density": {
      export: "ReadingDensityExample",
      markdown:
        "Comfortable is the default. Choose Compact to update the host. The host disables Wide.",
    },
  },
})

const variantsWithControls = defineExampleSet({
  ...publicationDefaults,
  modules: { solid: surfaces, react: reactSurfaces },
  members: {
    "variant-playground": {
      export: "PreviewLabel",
      markdown:
        "The preview links to the framework host guide. Change its label or select a framework to load the corresponding component.",
      configure: ({ file }) => ({
        initialProps: { label: "Choose a Web host" },
        controls: {
          source: file,
          export: "PreviewLabel",
          props: [{ name: "label", kind: "string", value: "Choose a Web host" }],
        },
      }),
    },
  },
})

export default defineExtension({
  id: "docs-sdk-official/framework-examples",
  version: "1.0.0",
  examples: [
    ...examples,
    ...controlExamples,
    ...tableExamples,
    ...playgrounds,
    ...readingDensity,
    ...variantsWithControls,
  ],
})
