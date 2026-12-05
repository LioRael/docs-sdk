import { expect, test } from "@playwright/test"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { serveDev } from "../packages/cli/src/dev.ts"

test("dev adds, updates and removes an extension contribution without a central config", async ({
  page,
}) => {
  test.setTimeout(60_000)
  const root = await mkdtemp(resolve(".docs-sdk/discovery-dev-"))
  const content = join(root, "content")
  const activation = join(content, "extensions", "notes.extension.ts")
  await mkdir(join(content, "pages", "guide"), { recursive: true })
  await writeFile(join(content, "pages", "guide", "start.md"), "# Start")
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  const note = (text: string) => `
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    export default defineExtension({
      id: "fixtures/notes", version: "1.0.0",
      views: [{ id: "notes", title: "Release notes", scope: "guide", content: [{ markdown: ${JSON.stringify(text)} }] }],
    })
  `
  try {
    server = await serveDev(root, { port: 0, log() {} })
    const home = new URL("/guide/start/", server.url).href
    const published = new URL("/guide/notes/", server.url).href
    await page.goto(home)
    await expect(page.getByRole("heading", { name: "Start" })).toBeVisible()
    expect((await fetch(published)).status).toBe(404)
    await page.evaluate(() => ((window as unknown as { marker: number }).marker = 1))
    await mkdir(join(content, "extensions"))
    await writeFile(activation, note("Release marker one"))
    await expect.poll(async () => (await fetch(published)).status, { timeout: 20_000 }).toBe(200)
    // The open page updates in place once the build lands, and its navigation gains the new view.
    const link = page.getByRole("link", { name: "Release notes" }).first()
    await expect(link).toBeVisible({ timeout: 20_000 })
    expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1)
    await link.click()
    await expect(page).toHaveURL(published)
    await expect(page.getByText("Release marker one")).toBeVisible()
    await server.settled()
    await writeFile(activation, note("Release marker two"))
    await expect(page.getByText("Release marker two")).toBeVisible({ timeout: 20_000 })
    await server.settled()
    await rm(activation)
    await expect.poll(async () => (await fetch(published)).status, { timeout: 20_000 }).toBe(404)
  } finally {
    await page.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
