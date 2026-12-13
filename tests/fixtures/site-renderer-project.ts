import { cp, mkdir, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { copyReferencePublication } from "./reference-publication.js"

export async function writeSiteRendererProject(root: string, framework: "solid" | "react") {
  const files: Record<string, string> = {
    "docs.config.ts": `export default { site: { title: "Framework guide", theme: { navigationPreset: "sidebar" }, url: "https://example.test", agent: true, editUrl: "https://github.com/acme/docs/edit/main/{path}"${framework === "react" ? ', renderer: "react"' : ""} } }`,
    "content/pages/guide/setup.md":
      "---\ntitle: Setup\n---\n\n## Configure it\n\nInstall the toolkit.\n\n```ts title=\"setup.ts\"\nconst tag = \"<toolkit>\"\n```",
    "content/pages/guide/setup.render.tsx":
      'export default function SetupBody(props) { return <section data-setup-body>{props.children}</section> }',
    "content/pages/guide/setup.meta.json":
      '{"title":"Setup default","description":"Install the toolkit with the setup checklist."}',
    "content/pages/guide/orphan.render.tsx": 'export default () => <p>Unattached renderer</p>',
    "content/pages/guide/selected.md": "---\ntheme: guide-layout\n---\n\n# Named theme",
    "content/pages/guide/selected.theme.tsx":
      'export default { ArticleHeader: () => <p>Automatic override</p> }',
    "content/pages/guide/inherited.md": "---\ntheme: null\n---\n\n# Inherited theme",
    "content/pages/guide/inherited.theme.tsx":
      'export default { ArticleHeader: () => <p>Automatic override</p> }',
    "content/pages/guide/_meta.json": '{ "defaults": { "theme": "guide-layout" } }',
    "content/pages/guide/guide-layout.theme.tsx":
      'import "./guide-layout.css"; export default { Header: (props) => <div data-scope="named">{props.children}</div> }',
    "content/pages/guide/guide-layout.css": "html { --guide-scope-test: applied }",
    "content/pages/another/info.md":
      "# Another project\n\n## Scope\n\nUnscoped guide.\n\n```text\nexample commands\n```",
    "content/pages/guide/_theme.tsx":
      'export default { ArticleHeader: (props) => <div data-scope="folder">{props.children}</div> }',
    "content/pages/guide/_theme.react.tsx":
      'export default { ArticleHeader: (props) => <div data-scope="react-folder">{props.children}</div> }',
    "content/field/manual.md": "# Field manual\n\n## Field steps\n\nFollow the prescribed checks.",
    "content/field/_theme.tsx": 'export default { Header: null, ArticleHeader: (props) => <div data-scope="flat">{props.children}</div> }',
    "content/pages/overview.md": "# Overview\n\n[Read the controls guide](/interactions/)\n\n[Read the scoped guide](/portable/)",
    "content/pages/portable.md":
      "# Portable guide\n\n[Back to overview](/overview/)\n\n## First\n\nRead the guide.\n\n## Second\n\nFollow the guide.",
    "content/pages/portable.theme.tsx": `
      import "./portable.css"
      import { defineTheme } from "@docs-sdk-dev/${framework}/theme"
      const base = defineTheme({ slots: {
        "article.before": () => <p>Before portable article</p>,
        "article.after": () => <p>After portable article</p>,
        "outline.actions": () => <p>Base outline action</p>,
      } })
      export default defineTheme({
        extends: base,
        slots: { "outline.actions": null },
        tokens: { colors: { accent: "#112233" } },
      })
    `,
    "content/pages/portable.css": "html { --portable-scope-test: applied }",
    "content/pages/interactions.mdx": `# Controls

<Tabs>
<Tab title="First">

First tab content.

</Tab>
<Tab title="Second">

Second tab content.

</Tab>
</Tabs>

<Accordions type="single">
<Accordion id="account" title="Account details">

Account answer.

</Accordion>
</Accordions>`,
    "content/pages/another/info.theme.tsx": `export default {
  Layout: ({ regions }) => <div data-custom-layout>{regions.header()}{regions.navigation()}{regions.article()}{regions.outline()}{regions.footer()}</div>,
}`,
    "content/pages/guide/setup.theme.tsx":
      'export default { slots: { "outline.actions": ({ children }) => <div>{children}<a href="#configure-it">Setup shortcut</a></div>, "header.end": ({ children }) => <div data-header-controls>{children}</div> }, tokens: { colors: { accent: "#0c2238" } } }',
  }
  if (framework === "solid") {
    files["content/pages/guide/_setup-defaults.ts"] =
      'export const description = "Install the toolkit with the setup checklist."'
    files["content/pages/guide/setup.meta.ts"] =
      'import { description } from "./_setup-defaults.ts"; export default { title: "Setup default", description }'
    delete files["content/pages/guide/setup.meta.json"]
  }
  if (framework === "react") {
    files["docs.config.ts"] = `
          import { defineComponent, defineExample, schema, source } from "@docs-sdk-dev/core"
          import { inlineSource } from "@docs-sdk-dev/core/sources"
          export default {
            site: { title: "Framework guide", theme: { navigationPreset: "sidebar" }, renderer: "react", url: "https://example.test", agent: true, editUrl: "https://github.com/acme/docs/edit/main/{path}" },
            collections: [{
              id: "library", scope: "library",
              from: inlineSource(() => [{ id: "badge", title: "Badge", data: {} }]),
              template: { id: "library", source: "docs.config.ts", sections: [{
                id: "preview",
                build: () => ({
                  markdown: "Portable badge.",
                  example: {
                    id: "badge", source: "site/badge.example.tsx", files: ["site/badge.example.tsx"],
                    controls: { source: "site/badge.tsx", export: "Badge", props: [{ name: "label", kind: "string", value: "Ready" }] },
                  },
                }),
              }] },
            }],
            components: [
              defineComponent({ name: "VueCounter", framework: "vue", web: "site/vue-counter.vue", activation: "interaction", preload: "none", markdown: () => "Portable Vue counter." }),
              defineComponent({ name: "SvelteCounter", framework: "svelte", web: "site/svelte-counter.svelte", activation: "interaction", preload: "none", markdown: () => "Portable Svelte counter." }),
            ],
            examples: [defineExample({
              id: "react-preview",
              source: source.module("site/preview.tsx", { export: "Preview" }),
              execution: { framework: "react" },
              propsSchema: schema.object({ label: schema.string() }),
              initialProps: { label: "Preview" },
              markdown: "Portable React preview.",
            })],
          }
        `
    files["site/badge.tsx"] = 'export function Badge(props) { return <strong>{props.label}</strong> }'
    files["site/badge.example.tsx"] = 'import { Badge } from "./badge"; export default function Example() { return <Badge label="Ready" /> }'
    files["site/preview.tsx"] = `
          import { useState } from "react"
          export function Preview({ label }) {
            const [count, setCount] = useState(0)
            return <button onClick={() => setCount(count + 1)}>{label} {count}</button>
          }
        `
    files["content/pages/examples.mdx"] = '# Examples\n\n<Example ref="react-preview" />'
    files["content/pages/counters.mdx"] =
      "# Framework counters\n\n<VueCounter />\n\n<SvelteCounter />"
    await mkdir(join(root, "site"), { recursive: true })
    for (const file of ["vue-counter.vue", "svelte-counter.svelte"])
      await cp(join("examples/astro/src/components", file), join(root, "site", file))
    files["content/extensions/page-actions.extension.ts"] =
      'import { defineExtension } from "@docs-sdk-dev/core/extensions"; export default defineExtension({ id: "project/actions", version: "1.0.0", siteThemes: [{ id: "page-actions", server: "@docs-sdk-dev/site/plugins/page-actions", package: true, export: "pageActions", factory: { options: { placement: "outline" } } }] })'
    files["content/pages/views/counter.page.tsx"] = `
          import { content } from "@docs-sdk-dev/core/content"
          export { default } from "../../../site/counter.js"
          export const meta = { id: "counter", title: "Counter page", interactive: true }
          export const body = content.group([content.paragraph("Counter fallback.")])
        `
    files["site/counter.tsx"] = `
          import { useState } from "react"
          export default function Counter({ children }) {
            const [count, setCount] = useState(0)
            return <section><button onClick={() => setCount(count + 1)}>Count {count}</button>{children}</section>
          }
        `
  }
  files["docs.config.ts"] =
    `
        import { defineAccess } from "@docs-sdk-dev/core/access"
        const access = defineAccess({
          context: (request) => request.headers.get("cookie") === "conformance=member",
          policies: { member: (isMember) => isMember },
        })
      ` + files["docs.config.ts"]!.replace("export default {", "export default { access,")
  for (const [file, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, file)), { recursive: true })
    await writeFile(join(root, file), content)
  }
  await copyReferencePublication(root, { renderer: framework, privateAccess: true })
  await cp("apps/web/content/og.png", join(root, "content/pages/guide/reference.og.png"))
}
