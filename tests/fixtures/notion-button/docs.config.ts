import { compile as compileTailwind } from "tailwindcss"
import { defineSource, examples, discover } from "@docs-sdk-dev/core/sources"
import { notion } from "@docs-sdk-dev/cli/notion"
import { resourceSource } from "@docs-sdk-dev/core/resources"
import { value } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"
import { defineContextKey } from "@docs-sdk-dev/core/context"
import { doc, include, defineDocument } from "@docs-sdk-dev/core/authoring"
import { defineConfig } from "@docs-sdk-dev/site/config"

// The server supplies a captured Notion API transport. The browser never imports this module.
const connection = notion.connect({
  token: "recorded",
  fetch: (input, init) => {
    const remote = new URL(String(input))
    return fetch(new URL(remote.pathname + remote.search, "http://127.0.0.1:1"), init)
  },
})
const handbook = notion({
  root: { page: "00000000000000000000000000000001" },
  connection,
  sourceId: "guide",
  documentId: (page) => (page.id === "00000000000000000000000000000001" ? "button" : "sibling"),
})
const packageManager = defineContextKey({
  id: "packageManager",
  values: ["pnpm", "npm"],
  default: "pnpm",
  url: false,
  writable: true,
})
const framework = defineContextKey({
  id: "framework",
  values: ["react", "solid", "vue", "svelte"],
  default: "react",
  url: false,
})
const styling = defineContextKey({ id: "styling", values: ["css", "tailwind"], default: "css", url: false })
const tabs = content.tabs({
  bind: value.bind(value.context(packageManager)),
  items: ({ context, read }) =>
    context.options(packageManager).map((manager) => ({
      value: manager,
      label: String(read(value.data("labels." + manager))),
      content: content.code(
        value.compute("command", {
          manager,
          pkg: value.entity("component:button", "package"),
          framework: value.context(framework),
        }),
        "sh",
      ),
    })),
})
const choices = (key: typeof framework | typeof styling) =>
  content.tabs({
    bind: value.bind(value.context(key)),
    items: ({ context }) =>
      context.options(key).map((choice) => ({
        value: choice,
        label: choice,
        content: content.paragraph(choice),
      })),
  })
const demos = examples({ root: "site", discover: [discover.modules({ pattern: "example.meta.json" })] })
const body = [
  include(doc("guide/button")),
  tabs,
  tabs,
  content.dynamic(({ context, read }) => content.group([content.paragraph("Effective Button: " + context.get(framework)
    + " " + read(value.entity("component:button", "package")))])),
  choices(framework),
  choices(styling),
  content.example("button/basic"),
  content.example("button/basic", { context: { framework: "vue" }, locked: ["framework"] }),
]
export default defineConfig({
  entities: [
    {
      id: "component:button",
      type: "component",
      data: { package: "@acme/button" },
      provenance: [{ source: "docs.config.ts" }],
    },
  ],
  values: {
    data: {labels:{pnpm:"pnpm",npm:"npm"}},
    computed: {
      command: ({ args }) => {
        const { manager, pkg, framework } = args as Record<string, string>
        return { value: manager + (manager === "npm" ? " install " : " add ") + pkg + "-" + framework }
      },
    },
  },
  site: {
    context: {
      keys: [packageManager, framework, styling],
      grants: {
        Dynamic: {read:["framework"]},
        Tabs: { read: ["packageManager", "framework", "styling"], write: ["packageManager", "framework", "styling"] },
      },
    },
  },
  sources: [
    handbook,
    demos,
    defineSource({
      sourceId: "button-tailwind",
      async load({ read }) {
      const template=(await read("site/react-tailwind.tsx")).text
      const classes=template.match(/className:\s*"([^"]+)"/)?.[1]?.split(/\s+/)
      if (!classes) throw Error("The Tailwind variant must declare class names.")
      const compiler=await compileTailwind((await read("site/utilities.css")).text)
      return {assets:[{path:"notion-demo/button-tailwind.css",bytes:new TextEncoder().encode(compiler.build(classes))}]}
      },
    }),
    resourceSource({
      id: "reviewed-buttons",
      sources: [
        { id: "example:button/basic", context: { framework: "solid", review: "authored" }, source: "site/solid.tsx" },
      ],
      targets: [],
      steps: [
        {
          id: "review",
          version: "1",
          kind: "example",
          from: { review: "authored" },
          to: { review: "verified" },
          transform: (text) => text,
          validate: (text) => {
            if (!text.includes("export function Button(")) throw Error("Expected the Button export.")
          },
        },
      ],
    }),
  ],
  pages: [
    defineDocument({
      id: "button",
      scope: "views",
      title: "button",
      file: "docs.config.ts",
      placementRoute: "/walkthrough/button/",
      parts: body,
    }),
  ],
})
