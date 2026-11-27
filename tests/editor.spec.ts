import { test, expect } from "@playwright/test"
import { createServer, type ViteDevServer } from "vite"
import { resolve } from "node:path"

let server: ViteDevServer
let url: string
test.beforeAll(async () => {
  server = await createServer({ root: resolve("examples/editor"), configFile: false,
    server: { host: "127.0.0.1", port: 0 }, logLevel: "error" })
  await server.listen()
  url = server.resolvedUrls!.local[0]!
})
test.afterAll(async () => { await server?.close() })

test("author text, detach shared hours, edit a semantic note and compare draft with publication", async ({ page }) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  const preview = page.locator("#preview")
  await expect(preview).toContainText("Open Monday")
  await editor.locator("p").click()
  await page.keyboard.press("End")
  await page.keyboard.type(" Please sign in.")
  await expect(preview).toContainText("Please sign in.")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await expect(page.getByRole("status")).toHaveText("Published")
  await editor.getByText("fragment:hours").click()
  await page.getByRole("button", { name: "Detach selected fragment" }).click()
  await expect(editor.getByText("fragment:hours")).toHaveCount(0)
  await expect(editor).toContainText("Open Monday")
  await editor.getByText("editor.note").click()
  await page.locator("#note-text").fill("Bring your ticket.")
  await page.getByRole("button", { name: "Apply note" }).click()
  await expect(preview).toContainText("Bring your ticket.")
  await page.getByRole("button", { name: "Save draft" }).click()
  await expect(page.getByRole("status")).toHaveText("Draft saved")
  await page.getByLabel("Revision").selectOption("Published")
  await expect(preview).toContainText("Bring a water bottle.")
  await expect(preview).toContainText("Please sign in.")
  await page.getByLabel("Revision").selectOption("Draft")
  await expect(preview).toContainText("Bring your ticket.")
})

test("undo restores text in the preview and selection changes do not dirty the saved draft", async ({ page }) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  await editor.locator("p").click()
  await page.keyboard.press("End")
  await page.keyboard.type(" Added")
  await expect(page.locator("#preview")).toContainText(" Added")
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.locator("#preview")).not.toContainText(" Added")
  await page.getByRole("button", { name: "Save draft" }).click()
  await editor.getByText("fragment:hours").click()
  await expect(page.getByRole("status")).toHaveText("Draft saved")
})

test("editing, splitting and undo preserve one address for the original paragraph", async ({ page }) => {
  await page.goto(url)
  const editor = page.getByRole("textbox", { name: "Article content" })
  const original = editor.locator('[data-block-id="welcome"]')
  await original.click()
  await page.keyboard.press("End")
  await page.keyboard.type(" Today.")
  await expect(original).toContainText("Today.")
  await page.keyboard.press("Enter")
  await page.keyboard.type("New paragraph")
  await expect(editor.locator("p")).toHaveCount(2)
  await expect(original).toHaveCount(1)
  await expect(original).toContainText("Today.")
  await expect(page.locator("#preview")).toContainText("New paragraph")
  await page.keyboard.press("ControlOrMeta+z")
  await expect(page.locator("#preview")).not.toContainText("New paragraph")
  await expect(original).toHaveCount(1)
  await page.getByRole("button", { name: "Save draft" }).click()
  await expect(page.getByRole("status")).toHaveText("Draft saved")
})

test("editing a linked label preserves its URL, marks and adjacent image on publication", async ({ page }) => {
  await page.goto(url)
  const label = page.locator('[data-docs-link="/map"] strong')
  await label.click()
  await page.keyboard.type("new")
  await page.getByRole("button", { name: "Publish", exact: true }).click()
  await page.getByLabel("Revision").selectOption("Published")
  const link = page.locator('#preview a[href="/map"]')
  await expect(link).toHaveAttribute("title", "Visitor map")
  await expect(link.locator("strong")).toContainText("new")
  await expect(page.locator('#preview img[alt="Map legend"]')).toHaveAttribute("src", "/legend.svg")
})
