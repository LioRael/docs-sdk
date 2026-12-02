import { expect, test } from "@playwright/test"
import { createServer } from "vite"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { openPinnedReader } from "@docs-sdk-dev/core/document-reader"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"

test("a Solid app owns the help route and reads the selected publication without the Site shell", async ({ page }) => {
  const server = await createServer({ root: resolve("examples/embedded-solid"), server: { host: "127.0.0.1", port: 0 }, logLevel: "error" })
  try {
    await server.listen()
    const { renderHelp } = await server.ssrLoadModule("/src/server.tsx")
    const readText = (path: string) => readFile(resolve("apps/playground/dist/site", path), "utf8")
    const rendered = await renderHelp(JSON.parse(await readText("manifest.json")), readText, { scope: "guide", id: "getting-started" })
    expect(rendered).toContain("Start locally")
    expect(rendered).toContain("Product help")
    await page.goto(server.resolvedUrls!.local[0]!)
    const help = page.getByRole("complementary", { name: "Product help" })
    await expect(help.locator("pre")).toContainText("Start locally")
    await page.getByRole("navigation", { name: "Help topics" }).getByRole("link", { name: "Authoring", exact: true }).click()
    await expect(help.getByRole("heading")).toHaveText("Authoring")
    await expect(help.locator("pre")).toContainText("Keep section IDs stable")
    await expect(help.getByRole("navigation", { name: "Related sections" }).getByRole("link").first()).toBeVisible()
    const search = help.getByRole("combobox", { name: "Search help" })
    await search.fill("callout")
    await expect(help.getByRole("option").first()).toBeVisible()
    await search.press("ArrowDown")
    await expect(search).toHaveAttribute("aria-activedescendant", /.+/)
    await page.getByRole("link", { name: "Sign in", exact: true }).click()
    await expect(page.locator("article pre")).toContainText("POST /session")
    await page.getByRole("link", { name: "登录" }).click()
    await expect(page.locator("article pre")).toContainText("帐户令牌")
    await page.goto(server.resolvedUrls!.local[0]! + "#missing")
    await expect(help).toHaveText("Help unavailable for this edition.")
  } finally { await server.close() }
})

test("an HTTP host mounts private Solid help and authorizes each request before reading its publication", async ({ page, request }) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/private-solid-help-"))
  const vite = await createServer({ root: resolve("examples/embedded-solid"), server: { middlewareMode: true }, logLevel: "error" })
  let server: ReturnType<typeof createFetchServer> | undefined
  try {
    const reads: string[] = []
    async function build(audience: string) {
      const folder = resolve(root, audience)
      const pages = resolve(folder, "content/pages/help")
      await mkdir(pages, { recursive: true })
      await writeFile(resolve(pages, "dispatch.md"), `# Dispatch help\n\nThe ${audience} dispatch manual.\n`)
      await writeFile(resolve(pages, "details.md"), `# Dispatch details\n\nDetails for the ${audience} desk.\n`)
      const { inventoryRevision } = await buildSite(folder)
      return openPinnedReader(inventoryRevision, {
        readBytes(path) { reads.push(audience); return readFile(resolve(folder, "dist/site", path)) },
        sha256: bytes => createHash("sha256").update(bytes).digest("hex"),
      })
    }
    const north = await build("north"), south = await build("south")
    const sessions = new Map([["Bearer north", north], ["session=south", south]])
    const { createPrivateHelpHandler } = await vite.ssrLoadModule("/src/server.tsx") as typeof import("../examples/embedded-solid/src/server.tsx")
    server = createFetchServer("https://product.example", createPrivateHelpHandler({
      identity(pathname) {
        const id = /^\/workspace\/help\/([a-z]+)$/.exec(pathname)?.[1]
        return id ? { scope: "help", id } : undefined
      },
      href(route) {
        const id = /^\/help\/([a-z]+)\//.exec(route)?.[1]
        return id ? "/workspace/help/" + id : undefined
      },
      authorize: async req => sessions.get(req.headers.get("Authorization") ?? req.headers.get("Cookie") ?? "") ?? null,
      fallback: async req => new URL(req.url).pathname === "/workspace" ? new Response("Workspace home") : new Response(null, { status: 404 }),
    }))
    await new Promise<void>(done => server!.listen(0, "127.0.0.1", done))
    const address = server.address()
    if (!address || typeof address === "string") throw new Error("Expected an HTTP listener")
    const host = "http://127.0.0.1:" + address.port
    const path = host + "/workspace/help/dispatch"
    reads.length = 0
    expect((await request.get(path)).status()).toBe(403)
    expect(await (await request.get(host + "/workspace")).text()).toBe("Workspace home")
    expect((await request.get(host + "/manifest.json")).status()).toBe(404)
    expect((await request.get(host + "/workspace/help/missing", { headers: { Authorization: "Bearer north" } })).status()).toBe(404)
    expect(reads).toEqual([])
    for (const [headers, own, other] of [[{ Authorization: "Bearer north" }, "north", "south"], [{ Cookie: "session=south" }, "south", "north"]] as const) {
      const response = await request.get(path, { headers })
      expect(response.status()).toBe(200)
      expect(response.headers()["cache-control"]).toBe("private, no-store")
      expect(response.headers().vary).toBe("Authorization, Cookie")
      const html = await response.text()
      expect(html).toContain(`The ${own} dispatch manual.`)
      expect(html).not.toContain(`The ${other} dispatch manual.`)
      expect(html).toContain('href="/workspace/help/dispatch"')
      expect(reads.length).toBeGreaterThan(0)
      expect(new Set(reads.splice(0))).toEqual(new Set([own]))
      const head = await request.head(path, { headers })
      expect(head.status()).toBe(200)
      expect(await head.text()).toBe("")
      expect(reads).toEqual([])
    }
    await page.setExtraHTTPHeaders({ Authorization: "Bearer north" })
    await page.goto(path)
    await expect(page.getByRole("heading", { name: "Dispatch help" })).toBeVisible()
    await page.getByRole("navigation", { name: "Related sections" }).getByRole("link", { name: "Dispatch details" }).click()
    await expect(page).toHaveURL(host + "/workspace/help/details")
    await expect(page.locator("article pre")).toContainText("Details for the north desk.")
    sessions.set("Bearer north", south)
    expect(await (await request.get(path, { headers: { Authorization: "Bearer north" } })).text()).toContain("The south dispatch manual.")
    sessions.delete("Bearer north")
    reads.length = 0
    expect((await request.get(path, { headers: { Authorization: "Bearer north" } })).status()).toBe(403)
    expect(reads).toEqual([])
  } finally {
    const listening = server
    if (listening) await new Promise<void>(done => listening.close(() => done()))
    await vite.close()
    await rm(root, { recursive: true, force: true })
  }
})
