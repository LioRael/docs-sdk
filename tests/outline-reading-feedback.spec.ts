import { expect, test } from "@playwright/test"
import { createElement as h } from "react"
import { renderToString } from "react-dom/server"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { build } from "vite"
import { ReadingFixture } from "./fixtures/framework-parity/reading.js"

test("React outline, reading and feedback compose across SSR and scoped hydration", async ({
  browser,
  page,
}) => {
  test.setTimeout(90_000)
  const fixture = await readFile(
    new URL("./fixtures/framework-parity/reading.ts", import.meta.url),
    "utf8",
  )
  const serverMarkup = renderToString(h(ReadingFixture))
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/reading-controls-"))
  try {
    await writeFile(
      resolve(root, "app.ts"),
      fixture +
        `
      import { hydrateRoot } from "react-dom/client"
      hydrateRoot(document.querySelector("#host"), h(ReadingFixture), {
        onRecoverableError(error) { document.body.dataset.hydrationError = String(error) },
      })
    `,
    )
    await build({
      root,
      configFile: false,
      logLevel: "error",
      build: {
        rollupOptions: {
          input: resolve(root, "app.ts"),
          output: { entryFileNames: "app.js", codeSplitting: false },
        },
      },
    })
    const origin = "https://docs-reading.test"
    const markup = `<!doctype html><title>Documentation host</title><h3 id="second">Neighboring heading</h3>
      <div id="host">${serverMarkup}</div><script type="module" src="/app.js"></script>`
    await page.route(origin + "/app.js", (route) =>
      route.fulfill({ contentType: "text/javascript", path: resolve(root, "dist/app.js") }),
    )
    await page.route(origin + "/", (route) =>
      route.fulfill({ contentType: "text/html", body: markup }),
    )
    await page.goto(origin)
    const outline = page.getByRole("navigation", { name: "Document outline" })
    await expect(outline.getByRole("link", { name: "First" })).toHaveAttribute(
      "aria-current",
      "location",
    )
    await outline.getByRole("link", { name: "Read next" }).click()
    await expect(page.locator("#host #second")).toBeFocused()
    await expect(outline.getByRole("link", { name: "Read next" })).toHaveAttribute(
      "aria-current",
      "location",
    )
    await expect(page.getByRole("progressbar", { name: "Read progress" })).toHaveAttribute(
      "aria-valuenow",
      /^[1-9]\d+$/,
    )
    await page.getByRole("button", { name: "Update headings" }).click()
    await expect(outline.getByRole("link", { name: "Read next" })).toHaveAttribute(
      "href",
      "#updated",
    )
    await expect(outline.getByRole("link", { name: "Read next" })).toHaveAttribute(
      "aria-current",
      "location",
    )
    const mode = page.getByRole("combobox", { name: "Display mode" })
    await mode.click()
    await expect(page.getByRole("option", { name: "locked" })).toBeDisabled()
    await page.getByRole("option", { name: "compact" }).click()
    await expect(mode).toHaveText("compact")
    await expect(page.getByRole("button", { name: "Denied" })).toBeDisabled()
    await page.getByRole("button", { name: "Yes" }).click()
    await expect(page.getByText("error", { exact: true })).toBeVisible()
    await page.getByRole("button", { name: "Yes" }).click()
    await expect(page.getByText("sent", { exact: true })).toBeVisible()
    await expect(page.locator("body")).not.toHaveAttribute("data-hydration-error")

    const context = await browser.newContext({ javaScriptEnabled: false })
    try {
      const staticPage = await context.newPage()
      await staticPage.route(origin + "/", (route) =>
        route.fulfill({ contentType: "text/html", body: markup }),
      )
      await staticPage.goto(origin)
      await expect(
        staticPage
          .getByRole("navigation", { name: "Document outline" })
          .getByRole("link", { name: "Read next" }),
      ).toHaveAttribute("href", "#second")
      await expect(staticPage.getByRole("heading", { name: "Second heading" })).toBeAttached()
    } finally {
      await context.close()
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("a bound React document resolves async Markdown anchors in two instances", async ({
  page,
}) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/portable-outline-"))
  try {
    const entry = resolve(root, "app.ts")
    await writeFile(
      entry,
      `
      import { createElement as h, useState } from "react"
      import { createRoot } from "react-dom/client"
      import { DocsProvider } from "@docs-sdk-dev/react/client"
      import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
      import { Document } from "@docs-sdk-dev/react/document/client"
      import { documentKey } from "@docs-sdk-dev/reader"
      const identity = { scope: "guide", id: "start", dimensions: {} }
      const intro = "## Setup\\n\\n" + "Line\\n".repeat(40)
      const section = intro + "### Installation\\n\\nExtra.\\n\\nSemantic text.\\n" + "Trailing\\n".repeat(20)
      const title = "# Guide\\n\\n"
      const runtime = createDocsRuntime({ reader: { manifest: {
        buildRevision: "test", schemaVersion: 1,
        documents: [{ identity, key: documentKey(identity), route: "/guide/start/",
          title: "Guide", mode: "markdown", markdown: "index.md", provenance: [],
          sections: [{ id: "setup", title: "Setup", markdown: "setup.md", documentOffset: title.length, provenance: [],
            headings: [{ id: "installation", text: "Installation", depth: 3 }],
            headingRanges: [[intro.length, section.length]],
            outline: [{ anchor: "notes", text: "Notes", kind: "example", position: { index: 1, level: 4 } }],
            outlineRanges: { notes: [section.indexOf("Semantic text."), section.length] },
          }],
        }],
      }, readText: async path => {
        await new Promise(resolve => setTimeout(resolve, 25))
        return path === "index.md" ? title + section : section
      } } })
      function Demo() {
        const [revision, change] = useState(0)
        return h(DocsProvider, { runtime }, ["left", "right"].map(prefix =>
          h(Document.Root, { key: prefix, identity, anchorPrefix: prefix, surface: "page" },
            h(Document.Outline, { view: "full", "aria-label": prefix }),
            prefix === "right" && h("button", { onClick: () => change(value => value + 1) }, "Replace pane"),
            h("div", { key: prefix === "right" ? revision : 0, "data-docs-scroll-root": "", style: { height: 80, overflow: "auto" }},
              prefix === "left" ? h(Document.Section, { id: "setup" }) : h(Document.Content)))) )
      }
      createRoot(document.querySelector("main")).render(h(Demo))
    `,
    )
    await build({
      root,
      configFile: false,
      logLevel: "error",
      build: {
        rollupOptions: { input: entry, output: { entryFileNames: "app.js", codeSplitting: false } },
      },
    })
    const origin = "https://portable-outline.test"
    await page.route(origin + "/app.js", (route) =>
      route.fulfill({ contentType: "text/javascript", path: resolve(root, "dist/app.js") }),
    )
    await page.route(origin + "/", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><main></main><script type="module" src="/app.js"></script>',
      }),
    )
    await page.goto(origin + "/#right%3Anotes")
    const rightPane = page.locator("[data-docs-scroll-root]").nth(1)
    await expect.poll(() => rightPane.evaluate((element) => element.scrollTop)).toBeGreaterThan(0)
    await expect(page.locator('[id="left:installation"]')).toBeAttached()
    await expect(page.locator('[id="right:installation"]')).toBeAttached()
    const link = (side: string, name: string) =>
      page.getByRole("navigation", { name: side }).getByRole("link", { name })
    await link("left", "Installation").click()
    await expect(page).toHaveURL(/#left%3Ainstallation$/)
    await expect(page.locator('[id="left:installation"]')).toBeFocused()
    await page.getByRole("button", { name: "Replace pane" }).click()
    await expect(page.locator('[id="right:notes"]')).toBeAttached()
    await link("right", "Notes").click()
    await expect(page).toHaveURL(/#right%3Anotes$/)
    await expect(page.locator('[id="right:notes"]')).toBeFocused()
    await expect(link("right", "Notes")).toHaveAttribute("aria-current", "location")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
