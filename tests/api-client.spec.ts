import { test, expect } from "@playwright/test"
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createApiClientServer } from "../examples/api-client/src/server.ts"

test("Swagger UI executes the operation from a verified Docs SDK publication", async ({ page }) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/api-client-"))
  try {
    await cp("examples/content/content", resolve(root, "content"), { recursive: true })
    await cp("examples/content/src", resolve(root, "src"), { recursive: true })
    await writeFile(resolve(root, "package.json"), '{"type":"module"}')
    const { inventoryRevision } = await buildSite(root)
    const directory = resolve(root, "dist/site")
    const server = await createApiClientServer(directory, inventoryRevision)
    await new Promise<void>(done => server.listen(0, "127.0.0.1", done))
    try {
      const address = server.address()
      expect(address && typeof address === "object").toBeTruthy()
      const origin = "http://127.0.0.1:" + (address as { port: number }).port
      await page.goto(origin)
      await page.getByRole("button", { name: /POST.*\/session/i }).first().click()
      await page.getByRole("button", { name: "Try it out" }).click()
      const received = page.waitForResponse(response => response.url() === origin + "/session" && response.request().method() === "POST")
      await page.getByRole("button", { name: "Execute", exact: true }).click()
      expect((await received).status()).toBe(204)
      await expect(page.locator(".live-responses-table")).toContainText("204")
    } finally { await new Promise<void>(done => server.close(() => done())) }
    await writeFile(resolve(directory, "downloads/sessions.openapi.json"), "{}")
    await expect(createApiClientServer(directory, inventoryRevision)).rejects.toThrow(/differ/)
  } finally { await rm(root, { recursive: true, force: true }) }
})
