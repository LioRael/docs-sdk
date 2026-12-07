import { test, expect } from "@playwright/test"
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createApiClientServer } from "../examples/api-client/src/server.ts"

test("the SDK console and an external Swagger UI execute the same verified API", async ({
  page,
}) => {
  // A full, uncached site build runs first; on a busy CI runner it alone can approach the default 30 seconds.
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/api-client-"))
  try {
    await cp("examples/content/content", resolve(root, "content"), { recursive: true })
    await cp("examples/content/src", resolve(root, "src"), { recursive: true })
    await cp("examples/content/docs.config.ts", resolve(root, "docs.config.ts"))
    await writeFile(resolve(root, "package.json"), '{"type":"module"}')
    const { inventoryRevision } = await buildSite(root)
    const directory = resolve(root, "dist/site")
    const server = await createApiClientServer(directory, inventoryRevision)
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    try {
      const address = server.address()
      expect(address && typeof address === "object").toBeTruthy()
      const origin = "http://127.0.0.1:" + (address as { port: number }).port
      await page.goto(origin)
      const trigger = page.getByRole("button", { name: "POST /session" })
      await trigger.press("Enter")
      await expect(trigger).toHaveAttribute("aria-expanded", "true")
      await page.getByRole("button", { name: "Execute" }).press("Space")
      await expect(page.getByRole("status")).toHaveText("204 Signed in")
      await page.getByRole("link", { name: "Open in Swagger UI" }).click()
      await expect(page).toHaveTitle("Swagger UI")
      await page
        .getByRole("button", { name: /POST.*\/session/i })
        .first()
        .click()
      await page.getByRole("button", { name: "Try it out" }).click()
      const received = page.waitForResponse(
        (response) =>
          response.url() === origin + "/session" && response.request().method() === "POST",
      )
      await page.getByRole("button", { name: "Execute", exact: true }).click()
      expect((await received).status()).toBe(204)
      await expect(page.locator(".live-responses-table")).toContainText("204")
    } finally {
      await new Promise<void>((done) => {
        server.close(() => done())
        // Chromium can preconnect without sending a request. Node 22 may keep that socket past test teardown.
        server.closeAllConnections()
      })
    }
    await writeFile(resolve(directory, "downloads/sessions.openapi.json"), "{}")
    await expect(createApiClientServer(directory, inventoryRevision)).rejects.toMatchObject({
      code: "DOCS_ARTIFACT_INTEGRITY",
      location: { source: "downloads/sessions.openapi.json" },
    })
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
