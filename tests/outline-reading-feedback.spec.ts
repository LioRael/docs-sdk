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
    await page.getByLabel("Display mode").selectOption("compact")
    await expect(page.getByLabel("Display mode")).toHaveValue("compact")
    await expect(page.getByRole("option", { name: "locked" })).toBeDisabled()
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
