import {
  copyReferencePublication,
  expectReferencePublication,
  referenceRoute,
  referenceText,
} from "./fixtures/reference-publication.js"
import { expect, test } from "@playwright/test"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { buildSite } from "../packages/site/src/build.ts"
import { serveSite } from "../packages/site/src/site-server.ts"

for (const framework of ["solid", "react"] as const) {
  test(`the ${framework} Site scopes themes across static output and request SSR`, async ({
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/site-renderer-"))
    let server: Awaited<ReturnType<typeof serveSite>> | undefined
    try {
      const files: Record<string, string> = {
        "docs.config.ts": `export default { site: { title: "Framework guide"${framework === "react" ? ', renderer: "react"' : ""} } }`,
        "content/pages/guide/setup.md":
          "# Setup\n\n## Configure it\n\nInstall the toolkit.\n\n```text\nexample commands\n```",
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
        "content/pages/overview.md": "# Overview\n\n[Read the controls guide](/interactions/)",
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
          'export default { OutlineActions: () => <a href="#configure-it">Setup shortcut</a>, tokens: { colors: { accent: "#0c2238" } } }',
      }
      if (framework === "react") {
        files["docs.config.ts"] = `
          import { defineComponent, defineExample, schema, source } from "@docs-sdk-dev/core"
          export default {
            site: { title: "Framework guide", renderer: "react" },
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
        files["content/views/counter.view.ts"] = `
          import { defineView } from "@docs-sdk-dev/core/authoring"
          import { content } from "@docs-sdk-dev/core/content"
          export default defineView({
            id: "counter", title: "Counter page",
            content: [content.group([content.paragraph("Counter fallback.")])],
            view: { module: "site/counter.tsx", interactive: true },
          })
        `
        files["site/counter.tsx"] = `
          import { useState } from "react"
          export default function Counter({ children }) {
            const [count, setCount] = useState(0)
            return <section><button onClick={() => setCount(count + 1)}>Count {count}</button>{children}</section>
          }
        `
      }
      for (const [file, content] of Object.entries(files)) {
        await mkdir(dirname(join(root, file)), { recursive: true })
        await writeFile(join(root, file), content)
      }
      await copyReferencePublication(root)
      await buildSite(root, { ssr: true })
      const staticPage = await readFile(join(root, "dist/site/guide/setup/index.html"), "utf8")
      const scope = framework === "react" ? "react-folder" : "folder"
      expect(staticPage).toContain(`data-scope="${scope}"`)
      expect(staticPage).toContain("Setup shortcut")
      expect(staticPage).toContain('data-scope="named"')
      expect(staticPage).toContain("data-docs-scoped-style")
      if (framework === "react") expect(staticPage).toContain('data-docs-renderer="react"')
      server = await serveSite(root, { port: 0, host: "127.0.0.1" })
      const url = (path: string) => new URL(path, server!.url).href
      await expectReferencePublication(page, url(referenceRoute))
      expect(
        await (await request.get(url("/content" + referenceRoute + "index.md"))).text(),
      ).toContain(referenceText)
      await page.goto(url("/guide/setup/"))
      await expect(
        page.locator(`[data-scope="${scope}"]`).getByRole("heading", { name: "Setup" }),
      ).toBeVisible()
      await expect(page.getByRole("link", { name: "Setup shortcut" })).toHaveAttribute(
        "href",
        "#configure-it",
      )
      expect(
        await page
          .locator("html")
          .evaluate((root) =>
            getComputedStyle(root).getPropertyValue("--docs-color-accent").trim(),
          ),
      ).toBe("#0c2238")
      await expect(page.locator("html")).toHaveCSS("--guide-scope-test", "applied")
      await page.goto(url("/another/info/"))
      await expect(page.locator("head link[data-docs-scoped-style]")).toHaveCount(0)
      await expect(page.locator("html")).toHaveCSS("--guide-scope-test", "")
      await expect(page.getByRole("heading", { name: "Another project" })).toBeVisible()
      await expect(page.locator("[data-custom-layout]")).toHaveCount(1)
      await expect(page.locator("[data-scope]")).toHaveCount(0)
      expect(
        await page
          .locator("html")
          .evaluate((root) =>
            getComputedStyle(root).getPropertyValue("--docs-color-accent").trim(),
          ),
      ).not.toBe("#0c2238")
      expect(await (await request.get(url("/content/guide/setup/index.md"))).text()).toContain(
        "Install the toolkit.",
      )
      await page.goto(url("/overview/"))
      await page.evaluate(() => {
        document.documentElement.dataset.testReadingSession = "active"
      })
      await page.getByRole("link", { name: "Read the controls guide" }).click()
      await expect(page.getByRole("heading", { name: "Controls", exact: true })).toBeVisible()
      await expect(page.locator("html")).toHaveAttribute("data-test-reading-session", "active")
      await page.getByRole("tab", { name: "Second" }).click()
      await expect(page.getByText("Second tab content.")).toBeVisible()
      await expect(page.getByText("First tab content.")).toBeHidden()
      await page.getByRole("button", { name: "Account details" }).click()
      await expect(page.getByText("Account answer.")).toBeVisible()
      if (framework === "react") {
        await page.goto(url("/examples/"))
        await expect(page.getByText("Portable React preview.")).toBeVisible()
        await page.getByRole("button", { name: "Preview 0" }).click()
        await expect(page.getByRole("button", { name: "Preview 1" })).toBeVisible()
        await page.getByRole("textbox", { name: "label" }).fill("Live")
        await expect(page.getByRole("button", { name: "Live 1" })).toBeVisible()
        await page.goto(url("/overview/"))
        await page.waitForFunction(() => history.scrollRestoration === "manual")
        await page.evaluate(() => {
          document.documentElement.dataset.testReadingSession = "active"
        })
        await page.getByRole("link", { name: "Framework counters", exact: true }).first().click()
        await expect(
          page.getByRole("heading", { name: "Framework counters", exact: true }),
        ).toBeVisible()
        await expect(page.locator("html")).toHaveAttribute("data-test-reading-session", "active")
        await expect(page.getByText("Portable Vue counter.")).toBeVisible()
        await expect(page.getByText("Portable Svelte counter.")).toBeVisible()
        await expect(page.getByRole("button", { name: "Vue count 0" })).toHaveCount(0)
        await expect(page.getByRole("button", { name: "Svelte count 0" })).toHaveCount(0)
        await page.getByRole("button", { name: /Open VueCounter/i }).click()
        await page.getByRole("button", { name: "Vue count 0" }).click()
        await expect(page.getByRole("button", { name: "Vue count 1" })).toBeVisible()
        await expect(page.getByRole("button", { name: "Svelte count 0" })).toHaveCount(0)
        await page.getByRole("button", { name: /Open SvelteCounter/i }).click()
        await page.getByRole("button", { name: "Svelte count 0" }).click()
        await expect(page.getByRole("button", { name: "Svelte count 1" })).toBeVisible()
        await page.context().grantPermissions(["clipboard-read", "clipboard-write"])
        await page.goto(url("/another/info/"))
        await page.getByRole("button", { name: "Copy page" }).click({ timeout: 8000 })
        await expect
          .poll(() => page.evaluate(() => navigator.clipboard.readText()))
          .toContain("Unscoped guide.")
        await page.getByRole("button", { name: "Copy", exact: true }).click({ timeout: 8000 })
        await expect
          .poll(() => page.evaluate(() => navigator.clipboard.readText()))
          .toContain("example commands")
        await page.getByRole("button", { name: /Search/ }).click()
        await page.getByRole("combobox").fill("toolkit")
        await expect(page.getByRole("option").filter({ hasText: "Setup" }).first()).toBeVisible()
        const manifest = JSON.parse(await (await request.get(url("/manifest.json"))).text()) as {
          documents: { title: string; route: string }[]
        }
        const native = manifest.documents.find(({ title }) => title === "Counter page")
        expect(native).toBeDefined()
        await page.goto(url(native!.route))
        await expect(page.locator("head link[data-docs-native-client]")).toHaveCount(1)
        const counter = page.getByRole("button", { name: "Count 0" })
        await expect(counter).toBeVisible()
        await expect(page.getByText("Counter fallback.")).toBeVisible()
        await expect(async () => {
          await counter.click({ timeout: 1000 })
          await expect(page.getByRole("button", { name: "Count 1" })).toBeVisible({ timeout: 650 })
        }).toPass({ timeout: 10_000 })
      }
    } finally {
      await server?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}

for (const renderer of ["solid", "react"] as const) {
  test(`${renderer} scoped layouts can place conditional reading controls under a mount path`, async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/site-reading-"))
    let host: Awaited<ReturnType<typeof serveSite>> | undefined
    try {
      await mkdir(join(root, "content/pages"), { recursive: true })
      await writeFile(
        join(root, "docs.config.ts"),
        `
        export default {
          site: { renderer: "${renderer}", url: "https://example.test/manual/" },
          dimensions: {
            runtime: { kind: "preference", label: "Runtime", values: ["node", "browser"], default: "node" },
            detail: { kind: "preference", label: "Detail", values: ["brief", { id: "deep", when: { runtime: "browser" } }], default: "brief" },
          },
        }
      `,
      )
      await writeFile(
        join(root, "content/pages/guide.md"),
        "# Mounted guide\n\n## Options\n\nPick a runtime.",
      )
      await writeFile(
        join(root, "content/pages/guide.theme.tsx"),
        `
        export default {
          Layout: ({ regions, dimensionControls }) => <div>
            {regions.header()}
            <aside aria-label="Custom reading options">{dimensionControls("tools", "runtime")}{dimensionControls("tools", "detail")}</aside>
            {regions.article()}
          </div>,
        }
      `,
      )
      await buildSite(root, { ssr: true })
      host = await serveSite(root, { port: 0, host: "127.0.0.1" })
      await page.goto(new URL("/manual/guide/", host.url).href)
      await expect(page.getByRole("heading", { name: "Mounted guide" })).toBeVisible()
      const tools = page.getByRole("complementary", { name: "Custom reading options" })
      await tools.getByRole("combobox", { name: "Runtime" }).click()
      await page.getByRole("option", { name: "browser" }).click()
      await expect(page).toHaveURL(/[?&]ctx.runtime=browser/)
      await tools.getByRole("combobox", { name: "Detail" }).click()
      await page.getByRole("option", { name: "deep" }).click()
      await expect(page).toHaveURL(/[?&]ctx.detail=deep/)
      await page.reload()
      await expect(tools.getByRole("combobox", { name: "Detail" })).toContainText("deep")
    } finally {
      await host?.close()
      await rm(root, { recursive: true, force: true })
    }
  })
}
