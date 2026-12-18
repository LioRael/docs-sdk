import { expect, test } from "@playwright/test"
import { resolve } from "node:path"
import { createServer } from "vite"
import { buildSite } from "@docs-sdk-dev/site/build"

test("headless help keeps the host shell across navigation and Back", async ({ page }) => {
  test.setTimeout(60_000)
  const root = resolve("examples/headless")
  await buildSite(resolve(root, "publication"))
  const server = await createServer({
    root,
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  })
  try {
    await server.listen()
    const styleRequests: string[] = []
    page.on("request", (request) => {
      if (request.resourceType() === "stylesheet")
        styleRequests.push(new URL(request.url()).pathname)
    })
    await page.goto(server.resolvedUrls!.local[0]!)
    const main = page.getByRole("main")
    const sidebar = page.getByRole("navigation", { name: "Topics" })
    const version = page.getByRole("combobox", { name: "Version" })
    await expect(main.getByRole("heading", { name: "Install the current client" })).toBeVisible()
    await expect(version).toHaveValue("/guide/install/")
    await expect(page.getByRole("link", { name: "Requirements" })).toHaveAttribute(
      "href",
      "#/guide/install/#requirements",
    )
    // Mark the actual nodes; a router that rebuilds the shell would lose the marker.
    await page.locator("#product-header, #product-sidebar").evaluateAll((nodes) => {
      for (const node of nodes) node.setAttribute("data-probe", "original")
    })
    await sidebar.getByRole("link", { name: "Configure the current client" }).click()
    await expect(main).toContainText("Use an access token")
    await page.goBack()
    await expect(main).toContainText("Use the managed installer")
    await expect(page.locator("[data-probe=original]")).toHaveCount(2)

    await version.selectOption({ label: "v1" })
    await expect(main).toContainText("Use the legacy installer")
    const search = page.getByRole("searchbox", { name: "Search docs" })
    const results = page.getByRole("list", { name: "Search results" })
    await search.fill("token")
    await expect(results.getByRole("link", { name: "Configure the classic client" })).toBeVisible()
    await expect(results.getByRole("link", { name: "Configure the current client" })).toHaveCount(0)
    await results.getByRole("link", { name: "Configure the classic client" }).click()
    await expect(main).toContainText("Use the legacy token")
    await expect(page.locator("[data-probe=original]")).toHaveCount(2)
    expect(styleRequests).toEqual(["/host.css"])
    await expect(page.locator("html")).not.toHaveAttribute("data-docs-islands-theme", "")
  } finally {
    await server.close()
  }
})
