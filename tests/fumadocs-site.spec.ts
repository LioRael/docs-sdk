import { test, expect } from "@playwright/test"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { handbook } from "../examples/fumadocs/src/server.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"

test("the host routes authored help and provider-backed reference pages through one Fumadocs tree", async ({ page }) => {
  const dir = await mkdtemp(join(tmpdir(), "handbook-"))
  try {
    const faq = join(dir, "faq.mdx")
    const prose = '# Licensing\n\n<SupportNote title="Renewal">\n\nKeep your **receipt**.\n\n</SupportNote>'
    await writeFile(faq, prose)
    const spec = JSON.parse(await readFile("content/api/components.openapi.json", "utf8"))
    const file = join(dir, "registry.json")
    await writeFile(file, JSON.stringify(spec))
    let live = await handbook(faq, file)
    const server = createFetchServer("http://localhost", request => live(request))
    await new Promise<void>(done => server.listen(0, "127.0.0.1", done))
    try {
      const address = server.address()
      if (!address || typeof address === "string") throw new Error("Missing handbook listener")
      const origin = "http://127.0.0.1:" + address.port
      await page.goto(origin + "/handbook")
      const menu = page.getByRole("navigation", { name: "Handbook" })
      await menu.getByRole("link", { name: "Licensing" }).click()
      await expect(page.getByRole("article").getByText("receipt", { exact: true })).toBeVisible()
      await expect(page.getByRole("article")).toContainText("Contact the support team")
      await menu.getByRole("link", { name: "Get a component" }).click()
      await expect(page).toHaveURL(origin + "/handbook/api/getComponent")
      await expect(page.locator("main code")).toHaveText("GET /components/{id}")
      await expect(page.getByRole("main")).toContainText("No component has this ID.")
      delete spec.paths["/components/{id}"].get
      spec.paths["/components"].get.summary = "Browse registry"
      await writeFile(file, JSON.stringify(spec))
      live = await handbook(faq, file)
      expect((await page.reload())?.status()).toBe(404)
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible()
      const head = await page.request.head(origin + "/handbook/support/licensing")
      expect(head.status()).toBe(200)
      expect(await head.text()).toBe("")
      await page.goto(origin + "/handbook")
      await expect(menu.getByRole("link", { name: "Get a component" })).toHaveCount(0)
      await menu.getByRole("link", { name: "Browse registry" }).click()
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Browse registry")
      expect(await readFile(faq, "utf8")).toBe(prose)
    } finally { await new Promise<void>(done => server.close(() => done())) }
  } finally { await rm(dir, { recursive: true, force: true }) }
})
