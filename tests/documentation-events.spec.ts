import { execFileSync } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { extname, resolve } from "node:path"
import { expect, test } from "@playwright/test"

test("a static Site observer records committed soft visits once per page", async ({
  page,
  context,
}) => {
  test.setTimeout(90_000)
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://localhost",
  })
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/event-observer-"))
  try {
    await cp(resolve("tests/fixtures/event-observer-site"), root, { recursive: true })
    execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "build", "--root", root])
    await page.route("http://localhost/**", async (request) => {
      const { pathname } = new URL(request.request().url())
      const file = resolve(
        root,
        "dist/site",
        "." + pathname + (pathname.endsWith("/") ? "index.html" : ""),
      )
      const contentType = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[
        extname(file)
      ]
      try {
        await request.fulfill({ body: await readFile(file), contentType })
      } catch {
        await request.fulfill({ status: 404 })
      }
    })
    await page.addInitScript(() => {
      const observed: string[] = []
      window.addEventListener("documentation-observed", (event) => {
        const { name, data } = (
          event as CustomEvent<{ name: string; data: { subject: { document: string } } }>
        ).detail
        if (name !== "section.read") observed.push(name + ":" + data.subject.document)
        if (name === "content.copied") document.documentElement.dataset.copy = JSON.stringify(data)
        if (name === "product.switched")
          document.documentElement.dataset.product = JSON.stringify(data)
        document.documentElement.dataset.observed = JSON.stringify(observed)
      })
    })
    await page.goto("http://localhost/guide/start/")
    await expect(page.locator("html")).toHaveAttribute(
      "data-observed",
      JSON.stringify(["document.read:document:guide/start"]),
    )
    const copy = page.getByRole("button", { name: "Copy", exact: true })
    await expect(copy).toBeVisible()
    await copy.focus()
    await page.keyboard.press("Enter")
    await expect(page.locator("html")).toHaveAttribute("data-copy", /"format":"code"/)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("toolkit init\n")
    expect(await page.locator("html").getAttribute("data-copy")).not.toContain("toolkit init")
    await page.getByRole("button", { name: "Copy page", exact: true }).click()
    await expect(page.locator("html")).toHaveAttribute("data-copy", /"format":"markdown"/)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("# Start")
    expect(await page.locator("html").getAttribute("data-copy")).not.toContain("# Start")
    await page.getByRole("link", { name: "the setup guide" }).click()
    await expect(page).toHaveURL(/\/guide\/setup\/$/)
    await expect(page.locator("html")).toHaveAttribute(
      "data-observed",
      JSON.stringify([
        "document.read:document:guide/start",
        "content.copied:document:guide/start",
        "content.copied:document:guide/start",
        "document.read:document:guide/setup",
        "navigation.changed:document:guide/setup",
        "product.switched:document:guide/setup",
      ]),
    )
    await expect(page.locator("html")).toHaveAttribute(
      "data-product",
      /"from":".*start","product":".*setup"/,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
