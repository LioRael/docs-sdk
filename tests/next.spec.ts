import { test, expect } from "@playwright/test"
import { execFile, spawn, type ChildProcess } from "node:child_process"
import { once } from "node:events"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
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
  const deployment = join(scratch, "deployment")
  const deployedApp = join(deployment, "examples/next")
  await cp(join(app, ".next/standalone"), deployment, { recursive: true })
  await cp(join(app, ".next/static"), join(deployedApp, ".next/static"), { recursive: true })
  const probe = createServer().listen(0, "127.0.0.1")
  await once(probe, "listening")
  const address = probe.address()
  if (!address || typeof address === "string") throw new Error("Expected a loopback port.")
  await new Promise<void>((resolve, reject) => probe.close(error => error ? reject(error) : resolve()))
  server = spawn(process.execPath, ["server.js"], {
    cwd: deployedApp, env: { ...process.env, PORT: String(address.port), HOSTNAME: "127.0.0.1", NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1", DOCS_PRIVATE_FIXTURE_TOKEN: privateToken,
      DOCS_PRIVATE_FIXTURE_FILE: publication.file }, stdio: ["ignore", "pipe", "pipe"],
  })
  closed = once(server, "exit")
  const errors: Buffer[] = []
  server.stderr?.on("data", (chunk: Buffer) => errors.push(chunk))
  const lines = createInterface({ input: server.stdout! })
  for await (const line of lines) {
    const found = /http:\/\/127\.0\.0\.1:\d+/.exec(line)?.[0]
    if (found) { origin = found; break }
  }
  expect(origin, Buffer.concat(errors).toString()).toBeTruthy()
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
  expect(staticHtml).not.toContain("data-docs-anchor-contract=")
  const referenceHtml = await readFile(join(app, ".next/server/app/guide/reference.html"), "utf8")
  expect(referenceHtml).toMatch(/id="settings" data-reference-heading=""/)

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
  const oldRoute = await fetch(origin + "/old-start", { redirect: "manual" })
  expect(oldRoute.status).toBe(308)
  expect(oldRoute.headers.get("location")).toBe("/guide/start/")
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

test("Vue and Svelte preview modules stay idle until their own activation", async ({ page }) => {
  await page.goto(origin + "/guide/preview")
  for (const name of ["Vue", "Svelte"]) {
    await expect(page.getByRole("button", { name: name + " count 0" })).toHaveCount(0)
    await page.getByRole("button", { name: "Open " + name + " counter" }).click()
    await page.getByRole("button", { name: name + " count 0" }).click()
    await expect(page.getByRole("button", { name: name + " count 1" })).toBeVisible()
  }
  await expect(page.getByRole("button", { name: "Open Solid counter" })).toBeVisible()
})

test("compiled bindings drive tabs, variants and shareable URLs in React", async ({ browser, page }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const fallback = await context.newPage()
    await fallback.goto(origin + "/guide/runtime")
    await expect(fallback.getByText("Node reads the configuration.")).toBeVisible()
    await expect(fallback.getByText("Bun reads the configuration.")).toBeHidden()
  } finally { await context.close() }
  await page.goto(origin + "/guide/runtime?ctx.runtime=bun")
  await expect(page.getByRole("tab", { name: "Bun" })).toHaveAttribute("aria-selected", "true")
  await expect(page.getByText("Bun reads the configuration.")).toBeVisible()
  await page.getByRole("button", { name: "Run runtime badge" }).click()
  await expect(page.getByText("bun badge", { exact: true })).toBeVisible()
  await page.getByRole("tab", { name: "Node" }).click()
  await expect(page).toHaveURL(/ctx\.runtime=node$/)
  await expect(page.getByText("Node reads the configuration.")).toBeVisible()
  await expect(page.getByText("Bun reads the configuration.")).toBeHidden()
  await expect(page.getByText("bun badge", { exact: true })).toHaveCount(0)
  await page.getByRole("button", { name: "Run runtime badge" }).click()
  await expect(page.getByText("node badge", { exact: true })).toBeVisible()
})

test("React opens a scoped reference and edits and resets a lazy playground", async ({ page }) => {
  let references = 0
  page.on("request", request => { if (request.url().includes("/api/agent/guide/start")) references++ })
  await page.goto(origin + "/guide/reference")
  expect(references).toBe(0)
  await page.getByRole("button", { name: "Preview Installation guide" }).press("Enter")
  await expect(page.locator("pre").filter({ hasText: "This content is compiled by Docs SDK" })).toContainText("npm install @docs-sdk-dev/next")
  expect(references).toBe(1)
  await page.getByRole("button", { name: "Run badge example" }).press("Enter")
  await expect(page.getByText("Demo badge", { exact: true })).toBeVisible()
  await page.getByRole("textbox", { name: "label" }).fill("Edited badge")
  await page.getByRole("switch", { name: "highlighted" }).press("Space")
  await expect(page.getByText("Edited badge selected", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Reset props" }).click()
  await expect(page.getByText("Demo badge", { exact: true })).toBeVisible()
})

test("the default package manager binding restores a supported URL choice", async ({ page }) => {
  await page.goto(origin + "/guide/reference?pm=pnpm")
  await expect(page.getByRole("tab", { name: "pnpm", exact: true })).toHaveAttribute("aria-selected", "true")
  await expect(page.getByRole("tabpanel").filter({ hasText: "pnpm add @docs-sdk-dev/next" })).toBeVisible()
  await page.getByRole("tab", { name: "Bun", exact: true }).click()
  await expect(page).toHaveURL(/pm=bun$/)
  await expect(page.getByRole("tabpanel").filter({ hasText: "bun add @docs-sdk-dev/next" })).toBeVisible()
})

test("Next ships only selected profile scripts, styles and source with the traced publication", async ({ page, request }) => {
  const loaded = new Set<string>()
  page.on("request", event => {
    const path = new URL(event.url()).pathname
    if (path.startsWith("/resource-assets/")) loaded.add(path)
  })
  await page.goto(origin + "/guide/profiles")
  const activate = page.getByRole("button", { name: "Run example", exact: true })
  await expect(page.getByText("Activate the plain profile to see the example.")).toBeVisible()
  await expect(activate).toBeVisible()
  expect(loaded.size).toBe(0)
  await activate.click()
  await page.getByRole("button", { name: "Plain profile" }).click()
  await expect(page.getByRole("button", { name: "Plain activated" })).toBeVisible()
  expect([...loaded].some(path => path.includes("/accent/"))).toBe(false)
  await page.getByRole("tab", { name: "Accent" }).click()
  await expect(page.getByText("Activate the accent profile to see the example.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Plain activated" })).toHaveCount(0)
  await activate.click()
  const accented = page.getByRole("button", { name: "Accent profile" })
  await expect(accented).toHaveCSS("color", "rgb(102, 51, 153)")
  const css = [...loaded].find(path => path.includes("/accent/") && path.endsWith(".css"))!
  expect(css).toBeTruthy()
  const response = await request.get(origin + css)
  expect(response.headers()["content-type"]).toContain("text/css")
  expect((await request.get(origin + css, { headers: { "if-none-match": response.headers().etag! } })).status()).toBe(304)
  await page.getByText("Example source", { exact: true }).click()
  await expect(page.locator("details[open] code")).toContainText('import "./accent.css"')
  expect([...loaded].some(path => path.endsWith(".svg"))).toBe(true)
  expect((await request.get(origin + "/resource-assets/profile-fixture/unused/missing.js")).status()).toBe(404)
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
