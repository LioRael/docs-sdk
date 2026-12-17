import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { build } from "vite"
import { componentRegistry, createCompiler, defineComponent } from "@docs-sdk-dev/core"

const counter = defineComponent({
  name: "Counter",
  web: "counter.tsx",
  activation: "eager",
  markdown: () => "Portable counter.",
})
const compiler = createCompiler(
  async () => ({ text: "", revision: "test" }),
  undefined,
  undefined,
  {
    components: componentRegistry([counter]),
    renderPlan: true,
  },
)
const compileBody = async (text: string) =>
  (await compiler.page({ id: "body", scope: "help", title: "Body", file: "body.mdx", text }))
    .sections[0]!.artifacts[0]!

const startBody = await compileBody(
  [
    "### Instructions",
    "",
    "[Jump to instructions](#instructions)",
    "",
    "[Open another topic](/help/other/)",
    "",
    "<Counter>",
    "Original counter instruction.",
    "</Counter>",
  ].join("\n"),
)
const otherBody = await compileBody("### Instructions")

const source = `
  import { documentKey, documentEntityId, variantId } from "@docs-sdk-dev/reader"
  import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
  const makePage = (id, title, body) => {
    const identity = { scope: "help", id, dimensions: {} }
    return {
      identity, key: documentKey(identity), route: "/help/" + id + "/", title,
      mode: "markdown", markdown: id + ".md", provenance: [],
      sections: [
        {
          id: "setup", title: "Setup", markdown: id + "-setup.md", provenance: [],
          artifacts: [body],
          headings: [{ id: "instructions", text: "Instructions", depth: 3 }],
        },
        {
          id: "details", title: "Details", markdown: id + "-details.md", provenance: [],
          artifacts: [{ html: "<p>Additional material</p>" }],
        },
      ],
    }
  }
  const start = makePage("start", "Start here", ${JSON.stringify(startBody)})
  const other = makePage("other", "Another topic", ${JSON.stringify(otherBody)})
  other.presentation = { toc: false, sidebar: "related" }
  start.presentation = { sidebar: "primary", rendererProfile: "help", layout: "full" }
  const automatic = makePage("automatic", "Automatic help", start.sections[0].artifacts[0])
  const conditional = makePage("comfort", "Comfortable reading guide", { html: "<p>Additional help</p>" })
  conditional.availability = { density: "comfortable" }
  const documents = [start, other, automatic, conditional]
  const runtime = createDocsRuntime({
    reader: {
      manifest: {
        schemaVersion: 1, buildRevision: "surface-test", documents,
        navigationViews: [
          { name: "primary", context: {}, reads: [], nodes: [
            { id: "start-default", kind: "document", document: start.key, route: start.route, title: "Primary guide" },
          ] },
          { name: "related", context: {}, reads: [], nodes: [
            { id: "start-related", kind: "document", document: start.key, route: start.route, title: "Related starter" },
          ] },
        ],
        dimensionDeclarations: [{
          owner: { kind: "project" },
          source: "docs.config.ts",
          definitions: {
            density: { kind: "preference", default: "compact", values: ["compact", "comfortable"], label: "Surface density" },
            detail: { kind: "preference", default: "summary", values: ["summary", "full"],
              label: "Surface detail", when: { density: "comfortable" } },
          },
        }],
      },
      readText: async () => { throw new Error("Expected compiled content") },
      readDocument: async (page) => documents.find(({ key }) => key === page.key),
      readContext: () => ({
        keys: [{ id: "density", default: "compact", values: ["compact", "comfortable"], url: true }],
        dimensionBindings: { density: "project:density" },
        dimensionSelection: { names: { density: "density" }, edition: {} },
        grants: { Counter: { read: ["density"], write: ["density"] } },
      }),
      search: async (text, options) => text.startsWith("other") &&
        (options?.acceptDocument?.(variantId(documentEntityId(other.identity), other.identity.dimensions)) ?? true)
        ? [{ document: other.key, section: "setup", route: "/help/other/#instructions",
            title: other.title, context: {}, sources: [], snippet: "", score: 1 }]
        : [],
    },
  })
  runtime.reader.navigation = () => { throw new Error("The surface must use the selected reading navigation") }
  window.readingResolutions = []
  const resolvePage = runtime.resolvePage
  runtime.resolvePage = (request) => {
    window.readingResolutions.push(request)
    return resolvePage(request)
  }
  window.islandMounts = 0
  window.islandDisposals = 0
  const registry = { Counter: async () => ({ host, context, children }) => {
    const text = document.createElement("button")
    text.dataset.slot = children.map((child) => child.textContent).join("").trim()
    const update = () => { text.textContent = "Interactive instance: " + context?.get("density") }
    update()
    text.addEventListener("click", () => {
      context?.set("density", "comfortable")
      update()
    })
    host.append(text)
    window.islandMounts++
    return () => { window.islandDisposals++ }
  } }
`

for (const framework of ["solid", "react"] as const) {
  test(`${framework} surfaces keep their anchors, search, navigation and islands local`, async ({
    page,
  }) => {
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/document-surfaces-"))
    const entry = resolve(root, "app.ts")
    try {
      const adapter =
        framework === "solid"
          ? `
        import { createComponent as h } from "solid-js"
        import { dynamic, render } from "@solidjs/web"
        import { defineTheme } from "@docs-sdk-dev/solid/theme"
        const Region = dynamic(() => "div")
        const theme = defineTheme({
          ArticleHeader: (props) => Region({ get children() { return props.children }, "data-partial-header": "" }),
          Pagination: () => Region({ children: "Custom adjacent links" }),
          profiles: { help: { renderers: {
            heading: { variants: { 3: ({ node, context, renderDefault }) => Region({
              "data-rendered-anchor": node.anchor,
              "data-rendered-surface": context.surface,
              get children() { return renderDefault() },
            }) } },
            "component:Counter": ({ renderIslandFallback }) => renderIslandFallback(() => "Themed counter fallback"),
          } } },
          slots: {
            "header.start": (props) => Region({
              get children() {
                return [
                  Region({ children: "Custom header start" }),
                  props.dimensionControls?.("surface-header", "density"),
                  props.dimensionControls?.("surface-header", "detail"),
                  props.dimensionControls?.("surface-header", "missing"),
                ]
              },
            }),
            "brand.after": () => Region({ children: "Custom brand suffix" }),
            "navigation.filters": () => Region({ children: "Custom navigation filter" }),
            "outline.actions": () => "Custom outline action",
          },
        })
        import { DocsProvider } from "@docs-sdk-dev/solid"
        import { DocsPage, DocsEmbed, DocsPanel, DocsDialog } from "@docs-sdk-dev/solid/experience"
        import { SearchDialog } from "@docs-sdk-dev/solid/search-dialog"
        import { DocsAccess } from "@docs-sdk-dev/solid/access"
        import { createAgent } from "@ui-sdk/solid/agent"
        window.docsAgent = createAgent()
        render(() => h(DocsProvider, { runtime, get children() {
          return [
            h(DocsPage, { identity: start.identity, theme }),
            h(DocsPanel, { identity: start.identity, theme, content: { registry } }),
            h(DocsEmbed, { identity: start.identity, section: "setup", theme, lockedContext: { density: "compact" }, content: { theme: {} } }),
            h(DocsDialog, { identity: automatic.identity, context: { density: "comfortable" }, title: "Product help", trigger: "Open help", content: { registry } }),
            h(SearchDialog, { label: "Find help", search: (text, signal) => runtime.search(text, { signal }), navigate: (route) => { window.searchSelection = route } }),
            h(DocsAccess, { status: "denied", denied: "/plans/" }),
          ]
        } }), document.querySelector("main"))
      `
          : `
        import { createElement as h } from "react"
        import { createRoot } from "react-dom/client"
        import { defineTheme } from "@docs-sdk-dev/react/theme"
        const theme = defineTheme({
          ArticleHeader: ({ children }) => h("div", { "data-partial-header": "" }, children),
          Pagination: () => h("span", null, "Custom adjacent links"),
          profiles: { help: { renderers: {
            heading: { variants: { 3: ({ node, context, renderDefault }) =>
              h("div", { "data-rendered-anchor": node.anchor, "data-rendered-surface": context.surface }, renderDefault()),
            } },
            "component:Counter": ({ renderIslandFallback }) => renderIslandFallback(() => "Themed counter fallback"),
          } } },
          slots: {
            "header.start": ({ dimensionControls }) => h("div", null,
              h("span", null, "Custom header start"),
              dimensionControls?.("surface-header", "density"),
              dimensionControls?.("surface-header", "detail"),
              dimensionControls?.("surface-header", "missing"),
            ),
            "brand.after": () => h("span", null, "Custom brand suffix"),
            "navigation.filters": () => h("span", null, "Custom navigation filter"),
            "outline.actions": () => "Custom outline action",
          },
        })
        import { DocsProvider } from "@docs-sdk-dev/react/client"
        import { DocsPage, DocsEmbed, DocsPanel, DocsDialog } from "@docs-sdk-dev/react/experience"
        import { SearchDialog } from "@docs-sdk-dev/react/search-dialog"
        import { DocsAccess } from "@docs-sdk-dev/react/access"
        import { createAgent } from "@ui-sdk/react/agent"
        window.docsAgent = createAgent()
        createRoot(document.querySelector("main")).render(h(DocsProvider, { runtime },
          h(DocsPage, { identity: start.identity, theme }),
          h(DocsPanel, { identity: start.identity, theme, content: { registry } }),
          h(DocsEmbed, { identity: start.identity, section: "setup", theme, lockedContext: { density: "compact" }, content: { theme: {} } }),
          h(DocsDialog, { identity: automatic.identity, context: { density: "comfortable" }, title: "Product help", trigger: "Open help", content: { registry } }),
          h(SearchDialog, { label: "Find help", search: (text, signal) => runtime.search(text, { signal }), navigate: (route) => { window.searchSelection = route } }),
          h(DocsAccess, { status: "denied", denied: "/plans/" }),
        ))
      `
      await writeFile(entry, source + adapter)
      await build({
        root,
        configFile: false,
        logLevel: "error",
        build: {
          rollupOptions: {
            input: entry,
            output: { entryFileNames: "app.js", codeSplitting: false },
          },
        },
      })
      const origin = `https://${framework}-surfaces.test`
      await page.route(origin + "/app.js", (route) =>
        route.fulfill({ contentType: "text/javascript", path: resolve(root, "dist/app.js") }),
      )
      await page.route(origin + "/", (route) =>
        route.fulfill({
          contentType: "text/html",
          body: '<!doctype html><main></main><script type="module" src="/app.js"></script>',
        }),
      )
      await page.goto(origin)
      const initialRequests = await page.evaluate(
        () =>
          (window as unknown as { readingResolutions: { match?: string }[] }).readingResolutions,
      )
      expect(initialRequests).toHaveLength(3)
      expect(initialRequests.every(({ match }) => match !== "exact")).toBe(true)
      const full = page.locator("[data-docs-experience=page]")
      await expect(full.locator("[data-docs-layout]")).toHaveAttribute("data-layout", "full")
      for (const label of [
        "Custom adjacent links",
        "Custom header start",
        "Custom brand suffix",
        "Custom navigation filter",
      ])
        await expect(full.getByText(label, { exact: true })).toBeVisible()

      await expect(
        full
          .locator("[data-partial-header]")
          .getByRole("heading", { name: "Start here", level: 1 }),
      ).toBeVisible()
      await expect(full.getByText("Custom outline action")).toBeVisible()
      await expect(full.getByRole("link", { name: "Primary guide" })).toBeVisible()
      await expect(full.getByRole("navigation", { name: "On this page" })).toBeVisible()
      await expect(full.getByRole("progressbar", { name: "Reading progress" })).toBeVisible()
      const panel = page.locator("[data-docs-experience=panel]")
      const inline = page.locator("[data-docs-experience=inline]")
      const fullDensity = full.getByRole("combobox", { name: "Surface density" })
      await expect(fullDensity).toBeEnabled()
      await expect(inline.getByRole("combobox", { name: "Surface density" })).toBeDisabled()
      await expect(full.getByRole("combobox", { name: "Surface detail" })).toHaveCount(0)
      await expect(full.getByRole("combobox", { name: "missing" })).toHaveCount(0)
      await fullDensity.click()
      await page.getByRole("option", { name: "comfortable" }).click()
      await expect(full.getByRole("combobox", { name: "Surface detail" })).toBeVisible()
      await expect(panel.getByRole("combobox", { name: "Surface detail" })).toHaveCount(0)
      await fullDensity.click()
      await page.getByRole("option", { name: "compact" }).click()
      await expect(full.getByRole("combobox", { name: "Surface detail" })).toHaveCount(0)
      const density = panel.getByRole("button", { name: "Interactive instance: compact" })
      await expect(density).toHaveAttribute("data-slot", "Original counter instruction.")
      await density.click()
      await expect(
        panel.getByRole("button", { name: "Interactive instance: comfortable" }),
      ).toBeVisible()
      await expect(page).toHaveURL(origin + "/")
      const panelAnchor = panel.getByRole("heading", { name: "Instructions" })
      const inlineAnchor = inline.getByRole("heading", { name: "Instructions" })
      await expect(panelAnchor).toBeVisible()
      await expect(inlineAnchor).toBeVisible()
      const themedPanel = panel.locator('[data-rendered-surface="embedded"]')
      await expect(themedPanel).toHaveAttribute(
        "data-rendered-anchor",
        (await panelAnchor.getAttribute("id"))!,
      )
      await expect(themedPanel).toContainText("Instructions")
      await expect(full.locator('[data-rendered-surface="page"]')).toHaveAttribute(
        "data-rendered-anchor",
        "instructions",
      )
      await expect(full.getByText("Themed counter fallback")).toBeVisible()
      await expect(inline.locator("[data-rendered-surface]")).toHaveCount(0)
      expect(await panelAnchor.getAttribute("id")).not.toBe(await inlineAnchor.getAttribute("id"))
      await expect(inline.getByText("Additional material")).toHaveCount(0)
      await panel.getByRole("link", { name: "Jump to instructions" }).click()
      await expect(panelAnchor).toBeFocused()
      await expect(page).toHaveURL(origin + "/")

      const search = panel.getByRole("combobox", { name: "Search documentation" })
      await search.fill("other")
      await panel.getByRole("option", { name: "Another topic" }).click()
      await expect(
        panel.locator("[data-partial-header]").getByRole("heading", { name: "Another topic" }),
      ).toBeVisible()
      await expect(panel.getByRole("navigation", { name: "On this page" })).toHaveCount(0)
      await expect(panel.getByRole("link", { name: "Related starter" })).toBeVisible()
      await expect(panel.getByRole("link", { name: "Primary guide" })).toHaveCount(0)
      await expect(panel.getByText("Custom outline action")).toBeVisible()
      await expect(panel.getByRole("heading", { name: "Instructions" })).toBeVisible()
      await expect(inline.getByRole("heading", { name: "Start here" })).toBeVisible()
      await expect(page).toHaveURL(origin + "/")
      await panel.getByRole("button", { name: "Previous" }).click()
      await expect(panel.getByText("Interactive instance")).toBeVisible()
      await expect
        .poll(() =>
          page.evaluate(() => (window as unknown as { islandDisposals: number }).islandDisposals),
        )
        .toBeGreaterThan(0)

      const trigger = page.getByRole("button", { name: "Open help" })
      const agentOpened = await page.evaluate(async () => {
        const { docsAgent } = window as unknown as {
          docsAgent: {
            act(input: { steps: { ref: string; action: string }[] }): Promise<{ ok: boolean }>
          }
        }
        return (await docsAgent.act({ steps: [{ ref: "Open help", action: "press" }] })).ok
      })
      expect(agentOpened).toBe(true)
      const dialog = page.getByRole("dialog", { name: "Product help" })
      await expect(
        dialog.getByRole("button", { name: "Interactive instance: comfortable" }),
      ).toBeVisible()
      await expect(dialog.getByRole("link", { name: "Comfortable reading guide" })).toBeVisible()
      await page.keyboard.press("Escape")
      await expect(dialog).not.toBeVisible()
      await expect(trigger).toBeFocused()

      await expect(
        page.getByText("Your account does not have access to this documentation."),
      ).toBeVisible()
      await expect(page.getByRole("link", { name: "Review access options" })).toHaveAttribute(
        "href",
        "/plans/",
      )
      const searchTrigger = page.getByRole("button", { name: "Find help" })
      await searchTrigger.focus()
      await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k")
      const palette = page.getByRole("dialog", { name: "Find help" })
      const input = palette.getByRole("combobox", { name: "Find help" })
      await expect(input).toBeFocused()
      await input.fill("other")
      await palette.getByRole("option", { name: "Another topic" }).click()
      await expect(palette).not.toBeVisible()
      await expect
        .poll(() => page.evaluate(() => Reflect.get(window, "searchSelection") as unknown))
        .toBe("/help/other/#instructions")
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  })
}
