import { expect, test } from "@playwright/test"
import { appendFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite } from "@docs-sdk-dev/site/build"
import { servePreview } from "@docs-sdk-dev/site/dev"

test("one publication delivers a catalog README, native examples and the installed command registry", async ({
  page,
}) => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/showcases-"))
  let server: Awaited<ReturnType<typeof servePreview>> | undefined
  try {
    await cp("examples/showcases/content", join(root, "content"), { recursive: true })
    await cp("examples/showcases/docs.config.ts", join(root, "docs.config.ts"))
    const catalog = join(root, "content/sources/awesome.json")
    const rows = JSON.parse(await readFile(catalog, "utf8")) as { summary: string }[]
    rows[0].summary = "Read component documentation."
    await writeFile(catalog, JSON.stringify(rows))
    for (const framework of ["solid", "react"]) {
      await appendFile(
        join(root, "content/examples/bookmark-button." + framework + ".tsx"),
        `
import { createAgent } from "@ui-sdk/${framework}/agent"
if (typeof window !== "undefined") window.bookmarkAgent = createAgent()
`,
      )
    }
    await buildSite(root)
    const read = (path: string) => readFile(join(root, "dist/site", path), "utf8")
    const readme = await read("delivery/awesome/README.md")
    expect(readme).toContain("[UI SDK](https://ui-sdk.dev/) — Read component documentation.")
    expect(readme).not.toContain("docs check")
    expect(await read("content/awesome/ui-sdk/index.md")).toContain("Read component documentation.")
    expect(await read("content/cli/commands/index.md")).toContain("docs check")
    expect(await read("content/cli/operations/index.md")).toContain("docs.context")
    expect(await read("content/components/bookmark/index.md")).toContain("starts unpressed")
    server = await servePreview(root, { host: "127.0.0.1", port: 0 })
    for (const framework of ["solid", "react"]) {
      await page.goto(new URL("/components/bookmark/?ctx.framework=" + framework, server.url).href)
      await expect(
        page.getByText("@ui-sdk/" + framework + "/toggle", { exact: true }).first(),
      ).toBeVisible()
      const toggle = page.getByRole("button", { name: "Bookmark", exact: true })
      await expect(toggle).toHaveAttribute("aria-pressed", "false")
      const action = await page.evaluate(async () => {
        const { bookmarkAgent } = window as unknown as {
          bookmarkAgent: ReturnType<typeof import("@ui-sdk/solid/agent").createAgent>
        }
        const bookmark = bookmarkAgent.snapshot().find((control) => control.label === "Bookmark")
        if (!bookmark) return "missing"
        const result = await bookmarkAgent.act({
          steps: [{ ref: bookmark.ref, action: "setPressed", args: [true] }],
        })
        return { confirm: bookmark.confirm, ok: result.ok, actions: bookmark.actions }
      })
      expect(action).toMatchObject({
        confirm: expect.stringContaining("bookmark-button"),
        ok: false,
        actions: expect.arrayContaining(["setPressed"]),
      })
      await expect(toggle).toHaveAttribute("aria-pressed", "false")
      await toggle.press("Space")
      await expect(toggle).toHaveAttribute("aria-pressed", "true")
      await toggle.press("Enter")
      await expect(toggle).toHaveAttribute("aria-pressed", "false")
      await toggle.click()
      await expect(toggle).toHaveAttribute("aria-pressed", "true")
    }
  } finally {
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})
