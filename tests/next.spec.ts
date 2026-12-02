import { test, expect } from "@playwright/test"
import { execFile, spawn, type ChildProcess } from "node:child_process"
import { once } from "node:events"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { promisify } from "node:util"
import { buildPublication } from "@docs-sdk-dev/next/build"

const run = promisify(execFile)
const app = resolve("examples/next")
const privateText = "Confidential release marker for the authorized fixture."
const privateToken = "fixture-session"
let scratch: string
let server: ChildProcess
let closed: Promise<unknown>
let origin: string

test.beforeAll(async () => {
  test.setTimeout(120_000)
  scratch = await mkdtemp(join(tmpdir(), "docs-next-private-"))
  await mkdir(join(scratch, "content/pages/guide"), { recursive: true })
  await writeFile(join(scratch, "content/pages/guide/confidential.md"), "# Internal release\n\n" + privateText + "\n")
  const publication = await buildPublication(scratch)
  await run("bun", ["run", "build"], { cwd: app, env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" } })
  server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "start", "--port", "0", "--hostname", "127.0.0.1"], {
    cwd: app, env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", DOCS_PRIVATE_FIXTURE_TOKEN: privateToken,
      DOCS_PRIVATE_FIXTURE_FILE: publication.file }, stdio: ["ignore", "pipe", "pipe"],
  })
  closed = once(server, "exit")
  const lines = createInterface({ input: server.stdout! })
  for await (const line of lines) {
    const found = /http:\/\/127\.0\.0\.1:\d+/.exec(line)?.[0]
    if (found) { origin = found; break }
  }
  expect(origin).toBeTruthy()
})

test.afterAll(async () => {
  if (server && server.exitCode === null) server.kill()
  await closed
  if (scratch) await rm(scratch, { recursive: true, force: true })
})

test("Next publishes RSC static routes, Reader Markdown and a private request-time page", async ({ browser, request }) => {
  const manifest = JSON.parse(await readFile(join(app, ".next/prerender-manifest.json"), "utf8"))
  expect(manifest.routes["/guide/start"].initialRevalidateSeconds).toBe(60)
  expect(Object.keys(manifest.routes).some(path => path.includes("private"))).toBe(false)
  const client = await readFile(join(app, ".next/server/app/[[...slug]]/page_client-reference-manifest.js"), "utf8")
  expect(client).toContain("/react/dist/copy.js")
  expect(client).not.toMatch(/packages\/(react\/dist\/content|next\/dist\/server|node\/dist\/project)\.js/)
  const staticHtml = await readFile(join(app, ".next/server/app/guide/start.html"), "utf8")
  expect(staticHtml).toContain("This content is compiled by Docs SDK")
  expect(staticHtml).not.toContain(privateText)

  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await page.goto(origin + "/guide/start")
    await expect(page).toHaveTitle("Getting started")
    await expect(page.locator("h2#install")).toHaveText("Install")
    await page.getByRole("link", { name: "reference", exact: true }).click()
    await expect(page.locator("h2#settings")).toHaveText("Settings")
  } finally { await context.close() }

  const cached = await request.get(origin + "/guide/start")
  expect(cached.headers()["cache-control"]).toContain("s-maxage=60")
  await expect.poll(async () => (await request.get(origin + "/guide/start")).headers()["x-nextjs-cache"]).toBe("HIT")
  const markdown = await request.get(origin + "/api/markdown/guide/start")
  expect(markdown.headers()["content-type"]).toContain("text/markdown")
  expect(await markdown.text()).toContain("## Install")
  const agent = await request.get(origin + "/api/agent/guide/start?section=body")
  expect(agent.ok()).toBe(true)
  expect((await agent.json()).markdown).toContain("## Install")
  expect((await request.get(origin + "/api/agent/guide/confidential")).status()).toBe(404)
  const oldRoute = await request.get(origin + "/old-start", { maxRedirects: 0 })
  expect(oldRoute.status()).toBe(308)
  expect(oldRoute.headers().location).toMatch(/^\/guide\/start\/?$/)
  const privateUrl = origin + "/private/guide/confidential"
  const caller = { headers: { cookie: "docs-session=" + privateToken } }
  const [denied, permitted] = await Promise.all([request.get(privateUrl), request.get(privateUrl, caller)])
  expect(denied.status()).toBe(404)
  expect(permitted.status()).toBe(200)
  expect(permitted.headers()["cache-control"]).toContain("no-store")
  expect(await permitted.text()).toContain(privateText)
  expect(await (await request.get(privateUrl)).text()).not.toContain(privateText)
  expect((await request.get(origin + "/api/markdown/guide/confidential")).status()).toBe(404)
  expect(await (await request.get(origin + "/api/search?q=confidential")).json()).toEqual([])
  expect((await request.get(origin + "/guide/confidential")).status()).toBe(404)
})

test("the shared Copy primitive and UI SDK command palette work from the keyboard", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin })
  await page.goto(origin + "/guide/start")
  const copy = page.getByRole("button", { name: "Copy code" })
  await copy.focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("npm install @docs-sdk-dev/next")

  const trigger = page.getByRole("button", { name: "Search documentation" })
  await trigger.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "Search documentation" })
  await expect(dialog).toBeVisible()
  const search = dialog.getByRole("combobox")
  await expect(search).toBeFocused()
  await search.fill("settings")
  await expect(dialog.getByRole("option", { name: /Reference.*Settings/ })).toBeVisible()
  await search.press("Escape")
  await expect(search).toHaveValue("")
  await search.press("Escape")
  await expect(trigger).toBeFocused()
})

test("a registered Solid island mounts from a Next RSC document after activation", async ({ page }) => {
  await page.goto(origin + "/guide/preview")
  await expect(page.getByText("Press the counter to increase its displayed value.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Solid count 0" })).toHaveCount(0)
  await page.getByRole("button", { name: "Open Solid counter" }).click()
  await page.getByRole("button", { name: "Solid count 0" }).click()
  await expect(page.getByRole("button", { name: "Solid count 1" })).toBeVisible()
})

test("authored tabs preserve their server fallback and activate the matching heading", async ({ browser, page }) => {
  const staticBrowser = await browser.newContext({ javaScriptEnabled: false })
  try {
    const staticPage = await staticBrowser.newPage()
    await staticPage.goto(origin + "/guide/reference")
    await expect(staticPage.getByText("The default configuration is ready to use.")).toBeVisible()
    await expect(staticPage.locator("#overrides")).toBeVisible()
  } finally { await staticBrowser.close() }

  await page.goto(origin + "/guide/reference#overrides")
  const advanced = page.getByRole("tab", { name: "Advanced" })
  await expect(advanced).toHaveAttribute("aria-selected", "true")
  await expect(page.locator("#overrides")).toBeVisible()
  await advanced.press("ArrowLeft")
  await expect(page.getByRole("tab", { name: "Defaults" })).toHaveAttribute("aria-selected", "true")
  await expect(page.getByText("The default configuration is ready to use.")).toBeVisible()
})
