import { expectDocumentSession } from "./fixtures/document-session.js"
import {
  expectReferenceAccess,
  expectReferenceAgent,
  expectReferenceMetadata,
  expectReferenceNativePage,
  expectReferencePackageManager,
  expectConditionalDocument,
  expectReferenceResponse,
  expectReferenceRoutes,
  expectReferenceTemplateCondition,
  expectReferenceSearch,
  expectReferenceTabs,
  fieldQuery,
  referenceRoute,
} from "./fixtures/reference-publication.js"
import { test, expect } from "@playwright/test"
import { execFile, spawn, type ChildProcess } from "node:child_process"
import { once } from "node:events"
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { createServer } from "node:net"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { promisify } from "node:util"

const run = promisify(execFile)
type PrerenderManifest = { routes: Record<string, { initialRevalidateSeconds: number }> }
const app = resolve("examples/next")
const privateText = "Confidential release marker for the authorized fixture."
const privateToken = "fixture-session"
const sessions = {
  [privateToken]: { organization: "north", tier: "member" },
  "south-paid": { organization: "south", tier: "pro" },
  "north-staff": { organization: "north", tier: "pro", staff: true },
}
const cookie = (token: string) => ({ headers: { cookie: "docs-session=" + token } })
let scratch: string
let server: ChildProcess
let closed: Promise<unknown>
let origin: string
let serverErrors: Buffer[]

test.beforeAll(async () => {
  test.setTimeout(240_000)
  scratch = await mkdtemp(join(tmpdir(), "docs-next-private-"))
  await writeFile(join(scratch, "sessions.json"), JSON.stringify(sessions))
  await run("bun", ["run", "build"], {
    cwd: app,
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
  })
  const deployment = join(scratch, "deployment")
  const deployedApp = join(deployment, "examples/next")
  await cp(join(app, ".next/standalone"), deployment, { recursive: true })
  await cp(join(app, ".next/static"), join(deployedApp, ".next/static"), { recursive: true })
  const probe = createServer().listen(0, "127.0.0.1")
  await once(probe, "listening")
  const address = probe.address()
  if (!address || typeof address === "string") throw new Error("Expected a loopback port.")
  await new Promise<void>((resolve, reject) =>
    probe.close((error) => (error ? reject(error) : resolve())),
  )
  server = spawn(process.execPath, ["server.js"], {
    cwd: deployedApp,
    env: {
      ...process.env,
      PORT: String(address.port),
      HOSTNAME: "127.0.0.1",
      NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1",
      DOCS_FIXTURE_SESSIONS_FILE: join(scratch, "sessions.json"),
    },
    stdio: ["ignore", "pipe", "pipe"],
  })
  closed = once(server, "exit")
  serverErrors = []
  server.stderr?.on("data", (chunk: Buffer) => serverErrors.push(chunk))
  const lines = createInterface({ input: server.stdout! })
  for await (const line of lines) {
    const found = /http:\/\/127\.0\.0\.1:\d+/.exec(line)?.[0]
    if (found) {
      origin = found
      break
    }
  }
  expect(origin, Buffer.concat(serverErrors).toString()).toBeTruthy()
})

test.afterAll(async () => {
  if (server && server.exitCode === null) server.kill()
  await closed
  if (scratch) await rm(scratch, { recursive: true, force: true })
})

test("Next restores derived instance state in its native App Router document", async ({ page }) => {
  await expectDocumentSession(page, origin + "/guide/document-session/")
  // Document controls must remain in normal article flow, not overlap the docked search and dimension rows.
  await expect(
    page.locator("main").getByRole("button", { name: "Restore instance state" }),
  ).toBeVisible()
  await expect(page.locator(".bar").getByRole("link", { name: "GitHub" })).toBeVisible()
  await expect(
    page.locator(".bar").getByRole("button", { name: "Search documentation" }),
  ).toBeVisible()
})

test("Next publishes RSC static routes, Reader Markdown and a private request-time page", async ({
  browser,
  request,
  page: browserPage,
}) => {
  test.setTimeout(120_000)
  await expectReferenceRoutes(browserPage, origin)
  await expectReferenceTemplateCondition(browserPage, origin)
  await browserPage.goto(origin + referenceRoute)
  await expectReferenceTabs(browserPage)
  await expectReferenceAgent(await request.get(origin + "/api/agent/guide/reference"))
  await expectReferenceMetadata(browserPage)
  await expectReferenceNativePage(browserPage, origin)
  await expectReferenceResponse(await request.get(origin + "/api/markdown/guide/reference"))
  const fieldMarkdown = origin + "/api/markdown/guide/reference-inputs/regions/europe/field-check"
  await expectConditionalDocument(
    await request.get(fieldMarkdown),
    await request.get(fieldMarkdown + fieldQuery),
  )
  expectReferenceSearch(await (await request.get(origin + "/api/search?q=anemometer")).json())
  const manifest = JSON.parse(
    await readFile(join(app, ".next/prerender-manifest.json"), "utf8"),
  ) as PrerenderManifest
  expect(manifest.routes["/guide/start"].initialRevalidateSeconds).toBe(60)
  expect(Object.keys(manifest.routes).some((path) => path.includes("private"))).toBe(false)
  const client = await readFile(
    join(app, ".next/server/app/[...slug]/page_client-reference-manifest.js"),
    "utf8",
  )
  expect(client).toContain("/react/dist/copy.js")
  expect(client).not.toMatch(
    /packages\/(react\/dist\/content|next\/dist\/server|node\/dist\/project)\.js/,
  )
  // The dev refresh client exists only under devNext: production output leaves it out entirely.
  expect(client).not.toContain("dev-refresh")
  for (const entry of await readdir(join(app, ".next/static"), {
    recursive: true,
    withFileTypes: true,
  }))
    if (entry.isFile() && entry.name.endsWith(".js"))
      expect(await readFile(join(entry.parentPath, entry.name), "utf8")).not.toContain(
        "docs-dev-error",
      )
  const staticHtml = await readFile(join(app, ".next/server/app/guide/start.html"), "utf8")
  expect(staticHtml).toContain("This content is compiled by Docs SDK")
  expect(staticHtml).not.toContain(privateText)
  expect(staticHtml).toContain("<dt>audience</dt><dd>Application developers</dd>")
  expect(staticHtml).not.toContain("<dt>category</dt>")
  expect(staticHtml).not.toContain("Reserved metadata fixture")
  // The site theme's image renderer opts pages into the build's anchor check.
  expect(staticHtml).toContain("data-docs-anchor-contract=")
  const scripts = [...staticHtml.matchAll(/<script[^>]+src="\/_next\/(static\/[^"?]+\.js)"/g)].map(
    (match) => match[1]!,
  )
  expect(scripts.length).toBeGreaterThan(0)
  for (const path of new Set(scripts)) {
    const script = await readFile(join(app, ".next", path), "utf8")
    expect(script).not.toContain("Next author count")
  }
  const publicData = await readFile(join(app, ".docs-sdk/next-publication.json"), "utf8")
  expect(publicData).not.toMatch(
    /Confidential release marker|Internal release|confidential\.tsx|protectedNativeModules/,
  )
  const generatedRoutes = await readdir(join(app, "app/(docs-sdk-native)"), { recursive: true })
  expect(generatedRoutes.some((path) => path.includes("confidential"))).toBe(false)
  for (const relative of [".next/static", ".next/server/app"]) {
    const files = await readdir(join(app, relative), { recursive: true, withFileTypes: true })
    for (const file of files.filter(
      (item) =>
        item.isFile() && (relative.endsWith("/static") || /\.(?:rsc|html)$/.test(item.name)),
    )) {
      const built = await readFile(join(file.parentPath, file.name), "utf8")
      expect(built).not.toMatch(
        /Confidential release marker|data-private-author-view|Sandstone code name|Glacier code name|Canary readiness checklist/,
      )
    }
  }
  const referenceHtml = await readFile(join(app, ".next/server/app/guide/reference.html"), "utf8")
  expect(referenceHtml).toMatch(
    /<h2(?=[^>]* id="settings")(?=[^>]* data-reference-heading="")[^>]*>/,
  )

  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await page.goto(origin + "/guide/start")
    await expect(page).toHaveTitle("Getting started · Docs SDK integration")
    await expect(page.locator("h2#install")).toHaveText("Install")
    await page.getByRole("link", { name: "reference", exact: true }).click()
    await expect(page.locator("h2#settings")).toHaveText("Settings")
  } finally {
    await context.close()
  }

  await browserPage.goto(origin + "/guide/start/")
  const cardTitle = browserPage.locator('head meta[property="og:title"]')
  await expect(cardTitle).toHaveAttribute("content", "Getting started")
  await browserPage.getByRole("link", { name: "reference", exact: true }).click()
  await expect(browserPage).toHaveTitle("Reference · Docs SDK integration")
  await expect(cardTitle).toHaveCount(1)
  await expect(cardTitle).toHaveAttribute("content", "Reference")

  const cached = await request.get(origin + "/guide/start")
  expect(cached.headers()["cache-control"]).toContain("s-maxage=60")
  await expect
    .poll(async () => (await request.get(origin + "/guide/start")).headers()["x-nextjs-cache"])
    .toBe("HIT")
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
  const caller = cookie(privateToken)
  for (const path of ["/private/members/calibration", "/api/agent/private/members/calibration"]) {
    await expectReferenceAccess(
      await request.get(origin + path),
      await request.get(origin + path, caller),
    )
  }
  const [denied, permitted] = await Promise.all([
    request.get(privateUrl),
    request.get(privateUrl, caller),
  ])
  expect(denied.status()).toBe(404)
  expect(permitted.status(), Buffer.concat(serverErrors).toString()).toBe(200)
  expect(permitted.headers()["cache-control"]).toContain("no-store")
  const privateHtml = await permitted.text()
  expect(privateHtml).toContain(privateText)
  expect(privateHtml).toContain("data-private-author-view")
  const privateHead = privateHtml.split("</head>")[0]!
  expect(privateHead).toMatch(/name="robots" content="[^"]*noindex[^"]*noarchive/)
  expect(privateHead).not.toMatch(/Internal release|rel="canonical"|property="og:|name="twitter:/)
  const possibleImage = "/resource-assets/metadata/og/" + "0".repeat(64) + ".png"
  for (const credentials of [undefined, caller])
    expect((await request.get(origin + possibleImage, credentials)).status()).toBe(404)
  expect((await request.get(origin + "/api/markdown/private/guide/confidential")).status()).toBe(
    404,
  )
  const privateMarkdown = await request.get(
    origin + "/api/markdown/private/guide/confidential",
    caller,
  )
  expect(privateMarkdown.headers()["cache-control"]).toBe("private, no-store")
  expect(await privateMarkdown.text()).toContain(privateText)
  expect(await (await request.get(privateUrl)).text()).not.toContain(privateText)
  expect((await request.get(origin + "/api/markdown/guide/confidential")).status()).toBe(404)
  expect(await (await request.get(origin + "/api/search?q=confidential")).json()).toEqual([])
  expect((await request.get(origin + "/guide/confidential")).status()).toBe(404)
})

test("request-time HTML, outline, Markdown and Agent share the requested reading context", async ({
  browser,
  request,
}) => {
  const article = "/guide/reference-inputs/regions/europe/field-check"
  const scope = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await scope.newPage()
    expect((await page.goto(origin + article))?.status()).toBe(404)
    expect((await page.goto(origin + article + fieldQuery))?.status()).toBe(200)
    await expect(page.getByRole("heading", { name: "Field inspection" })).toBeVisible()
    await expect(page.getByRole("heading", { name: "Record the serial number" })).toBeVisible()
    await expect(
      page.getByRole("link", { name: "Record the serial number", exact: true }),
    ).toBeVisible()
    const markdown = await request.get(origin + "/api/markdown" + article + fieldQuery)
    const agent = await request.get(origin + "/api/agent" + article + fieldQuery)
    expect(markdown.ok()).toBe(true)
    expect(agent.ok()).toBe(true)
    const body = await markdown.text()
    expect(body).toContain("Record the serial number before adjusting the sensor.")
    expect((await agent.json()).markdown).toBe(body)
  } finally {
    await scope.close()
  }
})

test("Next enforces document, block, tenant and asset access across request endpoints", async ({
  request,
}) => {
  const member = cookie(privateToken)
  const paid = cookie("south-paid")
  const staff = cookie("north-staff")
  const page = "/private/guide/releases"
  const get = (path: string, caller?: ReturnType<typeof cookie>) =>
    request.get(origin + path, caller)
  const [memberPage, paidPage] = await Promise.all([get(page, member), get(page, paid)])
  expect(memberPage.status()).toBe(200)
  expect(await memberPage.text()).not.toContain("Early release window")
  expect(paidPage.status()).toBe(200)
  expect(await paidPage.text()).toContain("Early release window")
  expect((await get("/private/guide/operations", paid)).status()).toBe(404)
  expect((await get("/private/guide/operations", staff)).status()).toBe(200)
  expect((await get("/private/north/handbook", paid)).status()).toBe(404)
  const prefetched = await request.get(origin + page, {
    headers: { ...paid.headers, Purpose: "prefetch" },
  })
  expect(prefetched.status()).toBe(404)
  expect(await prefetched.text()).not.toContain("Early release window")

  const article = "/private/south/handbook"
  const marker = "Sandstone"
  for (const endpoint of ["/api/markdown", "/api/agent"]) {
    expect((await get(endpoint + article, member)).status()).toBe(404)
    const response = await get(endpoint + article, paid)
    expect(response.status()).toBe(200)
    expect(await response.text()).toContain(marker)
    expect(response.headers()["cache-control"]).toBe("private, no-store")
    expect(response.headers().vary).toMatch(/authorization.*cookie/i)
  }
  const fact = "/api/fact?id=" + encodeURIComponent("document:private/south/handbook")
  expect((await get(fact, member)).status()).toBe(404)
  expect((await get(fact, paid)).status()).toBe(200)
  expect(await (await get("/api/search?q=" + marker, member)).json()).toEqual([])
  expect(await (await get("/api/search?q=" + marker, paid)).text()).toContain(marker)
  const call = async (method: string, params: object, caller: ReturnType<typeof cookie>) => {
    const result = await request.post(origin + "/api/mcp", {
      ...caller,
      data: { jsonrpc: "2.0", id: 1, method, params },
    })
    expect(result.status()).toBe(200)
    expect(result.headers()["cache-control"]).toBe("private, no-store")
    return result.json() as Promise<{
      result?: { contents: { text: string }[] }
      error?: { code: number }
    }>
  }
  const uri = "docs://site/content/private/south/handbook/index.md"
  const allowedMcp = await call("resources/read", { uri }, paid)
  expect(allowedMcp.result!.contents[0].text).toContain(marker)
  const deniedMcp = await call("resources/read", { uri }, member)
  expect(deniedMcp.error!.code).toBe(-32002)
  expect(JSON.stringify(await call("resources/list", {}, member))).not.toContain("South handbook")
  expect(
    JSON.stringify(
      await call("tools/call", { name: "docs_context", arguments: { query: marker } }, paid),
    ),
  ).toContain(marker)

  const asset = "/protected-assets/release-window.txt"
  expect((await get(asset, member)).status()).toBe(404)
  const authorized = await request.get(origin + asset, {
    headers: { ...paid.headers, "If-None-Match": "*" },
  })
  expect(authorized.status()).toBe(200)
  expect(await authorized.text()).toContain("Canary readiness checklist")
  expect(authorized.headers().etag).toBeUndefined()
  expect(authorized.headers()["cache-control"]).toBe("private, no-store")
  try {
    const { ["south-paid"]: revoked, ...remaining } = sessions
    await writeFile(join(scratch, "sessions.json"), JSON.stringify(remaining))
    expect((await get(page, paid)).status()).toBe(404)
    expect((await get(fact, paid)).status()).toBe(404)
    expect(await (await get("/api/search?q=" + marker, paid)).json()).toEqual([])
    expect((await call("resources/read", { uri }, paid)).error!.code).toBe(-32002)
    expect(
      (
        await request.get(origin + asset, { headers: { ...paid.headers, "If-None-Match": "*" } })
      ).status(),
    ).toBe(404)
  } finally {
    await writeFile(join(scratch, "sessions.json"), JSON.stringify(sessions))
  }
})

test("native RSC, client-authored pages and custom layouts share published semantics", async ({
  page,
  browser,
  request,
}) => {
  const prerender = JSON.parse(
    await readFile(join(app, ".next/prerender-manifest.json"), "utf8"),
  ) as PrerenderManifest
  expect(prerender.routes["/guide/native-author"].initialRevalidateSeconds).toBe(60)
  expect(prerender.routes["/guide/native-client"].initialRevalidateSeconds).toBe(60)
  const noScript = await browser.newContext({ javaScriptEnabled: false })
  try {
    const document = await noScript.newPage()
    await document.goto(origin + "/guide/native-author")
    await expect(document).toHaveTitle("Next native authoring · Docs SDK integration")
    await expect(document.getByText("Compiled on the server")).toBeVisible()
    await expect(document.locator("h2#portable-setup")).toHaveText("Portable setup")
    await expect(document.getByText("Extra presentation notes.")).toBeVisible()
    await expect(
      document.locator("nav").getByRole("link", { name: "Portable setup", exact: true }),
    ).toHaveAttribute("href", "#portable-setup")
  } finally {
    await noScript.close()
  }

  await page.goto(origin + "/guide/native-author")
  const button = page.getByRole("button", { name: "Next author count 0" })
  await expect(button).toHaveAttribute("data-context-ready", "true")
  await button.click()
  await expect(page.getByRole("button", { name: "Next author count 1" })).toBeVisible()
  await page.getByLabel("Published guide").selectOption("reference")
  const action = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.request().headers()["next-action"] !== undefined,
  )
  await page.getByRole("button", { name: "Read guide on the server" }).click()
  expect((await action).ok()).toBe(true)
  await expect(page.getByRole("status").filter({ hasText: "Read on the server:" })).toHaveText(
    "Read on the server: Reference",
  )
  await page
    .getByRole("navigation", { name: "Documentation", exact: true })
    .getByRole("link", { name: "Getting started", exact: true })
    .click()
  await expect(page.locator("html")).not.toHaveAttribute("data-author-counter", "mounted")

  await page.goto(origin + "/guide/native-client")
  await expect(page.locator("h2#client-portable-body")).toHaveText("Client portable body")
  await page.getByRole("button", { name: "Next author count 0" }).click()
  await expect(page.getByRole("button", { name: "Next author count 1" })).toBeVisible()
  await page.goto(origin + "/guide/native-layout")
  await expect(
    page
      .locator("[data-custom-view-layout]")
      .getByRole("heading", { name: "Custom author layout" }),
  ).toBeVisible()

  const markdown = await (await request.get(origin + "/api/markdown/guide/native-author")).text()
  expect(markdown).toContain("## Portable setup")
  expect(markdown).not.toContain("Extra presentation notes")
  const fallback = await (await request.get(origin + "/api/markdown/guide/native-layout")).text()
  expect(fallback).toContain("portable reading alternative")
  const result = (await (
    await request.get(origin + "/api/search?q=universal%20authoring%20fixture")
  ).json()) as { route: string }[]
  expect(
    result.some((hit: { route: string }) => hit.route.split("#")[0] === "/guide/native-author/"),
  ).toBe(true)
})

test("the shared Copy primitive and UI SDK command palette work from the keyboard", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin })
  await page.goto(origin + "/guide/start")
  const copy = page.getByRole("button", { name: "Copy code" })
  await copy.focus()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "npm install @docs-sdk-dev/next",
  )

  const trigger = page.getByRole("button", { name: "Search documentation" })
  const prepared = page.waitForResponse(
    async (response) => {
      const path = new URL(response.url()).pathname
      return (
        path.startsWith("/_next/static/chunks/") &&
        path.endsWith(".js") &&
        response.ok() &&
        (await response.text()).includes("ui-search-dialog")
      )
    },
    { timeout: 8_000 },
  )
  await trigger.focus()
  await prepared
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await page.keyboard.press("ControlOrMeta+k")
  const dialog = page.getByRole("dialog", { name: "Search documentation" })
  await expect(dialog).toBeVisible()
  const search = dialog.getByRole("combobox")
  await expect(search).toBeFocused()
  await search.fill("settings")
  const result = dialog.getByRole("option", { name: /Reference.*Settings/ })
  await expect(result).toBeVisible()
  await expect(result.locator('[data-search="section"] mark')).toHaveText("Settings")
  await search.press("Escape")
  await expect(search).toHaveValue("")
  await search.press("Escape")
  await expect(trigger).toBeFocused()
})

test("Next hydrates the shared appearance control with a saved preference", async ({ page }) => {
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.emulateMedia({ colorScheme: "light" })
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(origin + "/guide/start")
  const article = page.locator("main")
  await expect(article).toHaveCSS("overflow-y", "auto")
  await expect(article).toHaveCSS("border-radius", "14px")
  await expect(article).toHaveCSS("padding-top", "64px")
  const group = page.getByRole("group", { name: "Appearance" })
  const dark = group.getByRole("button", { name: "Dark" })
  await dark.press("Space")
  await expect(dark).toHaveAttribute("aria-pressed", "true")
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(20, 20, 20)")
  await page.reload()
  await expect(dark).toHaveAttribute("aria-pressed", "true")
  await group.getByRole("button", { name: "System" }).press("Enter")
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(253, 253, 254)")
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(article).toHaveCSS("padding-top", "24px")
  expect(errors).toEqual([])
})

test("Next keeps the Islands repository action free of fallback UI SDK paint", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(origin + "/guide/start")
  const repository = page.locator(".bar").getByRole("link", { name: "GitHub" })
  const appearance = page.getByRole("group", { name: "Appearance" })

  for (const mode of ["Light", "Dark"]) {
    await appearance.getByRole("button", { name: mode }).click()
    await expect(repository).toHaveCSS("border-top-width", "0px")
    await expect(repository).toHaveCSS("border-radius", "10px")
    await expect(repository).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await repository.hover()
    await expect(repository).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
    await expect(repository).toHaveCSS("border-top-width", "0px")
    await page.mouse.move(800, 100)
  }
})

test("Next uses the Islands rail, article and drawer for outline appearance", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(origin + "/guide/runtime")
  const appearance = page.getByRole("combobox", { name: "Appearance" })
  const at = (location: string) =>
    page
      .locator(`[data-docs-appearance-location="${location}"]`)
      .getByRole("combobox", { name: "Appearance" })
  await expect(at("outline")).toBeVisible()
  await expect(
    page.locator(".ui-outline-rail > [data-docs-appearance-location=outline]"),
  ).toHaveCount(1)
  await expect(page.locator("footer")).toHaveCount(0)
  await appearance.click()
  await page.getByRole("option", { name: "Dark" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-docs-theme", "dark")
  await page.reload()
  await expect(appearance).toHaveText("Dark")
  await page.setViewportSize({ width: 960, height: 900 })
  await expect(at("article-end")).toBeVisible()
  await expect(appearance).toHaveCount(1)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator(".nav-mobile > summary:visible").click()
  await expect(at("drawer")).toBeInViewport()
  await expect(appearance).toHaveCount(1)
  await expect(appearance).toHaveText("Dark")
  await appearance.click()
  await page.getByRole("option", { name: "System" }).click()
  await expect(page.locator("html")).not.toHaveAttribute("data-docs-theme")
})

test("Next slides the Islands selector highlight between options, respecting reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto(origin + "/guide/runtime")
  const trigger = page.getByRole("combobox", { name: "Appearance" })
  await trigger.click()
  const list = page.getByRole("listbox")
  const light = list.getByRole("option", { name: "Light" })
  const dark = list.getByRole("option", { name: "Dark" })
  const marker = list.locator(".islands-hover-indicator")
  await light.hover()
  await expect(marker).toHaveCSS("opacity", "1")
  await marker.evaluate((node) => node.style.setProperty("transition-duration", "10s", "important"))
  const before = await marker.boundingBox()
  await dark.hover()
  await expect(marker).toHaveAttribute("data-moving", "bottom")
  const during = await marker.evaluate((node) => {
    const move = node
      .getAnimations()
      .find(
        (animation) => animation instanceof CSSTransition && animation.transitionProperty === "top",
      )
    if (!move?.effect) throw new Error("Expected a sliding selector highlight")
    move.pause()
    move.currentTime = Number(move.effect.getTiming().duration) / 2
    return node.getBoundingClientRect().top
  })
  expect(during).toBeGreaterThan(before!.y)
  expect(during).toBeLessThan((await dark.boundingBox())!.y)
  await dark.click()
  await expect(trigger).toHaveText("Dark")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await trigger.click()
  await light.hover()
  await expect(list.getByRole("option", { name: "Light" })).toHaveAttribute("data-highlighted", "")
  await expect(page.locator(".islands-hover-indicator[data-visible]")).toHaveCount(0)
})

test("Next slides one marker across TOC links without opening a selector first", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.goto(origin + "/guide/reference")
  const outline = page.locator(".outline [data-docs-toc]")
  const rows = outline.getByRole("link")
  const first = rows.first()
  const second = rows.nth(1)
  const marker = outline.locator(":scope > .islands-hover-indicator")

  await first.hover()
  await expect(marker).toHaveCSS("opacity", "1")
  await expect(marker).toHaveCSS("background-image", /linear-gradient/)
  await expect(first).toHaveCSS("background-image", "none")
  const initial = (await marker.boundingBox())!.y
  const target = (await second.boundingBox())!.y
  await marker.evaluate((node) => node.style.setProperty("transition-duration", "5s", "important"))
  await second.hover()
  await expect(marker).toHaveCount(1)
  const midpoint = await marker.evaluate((node) => {
    const slide = node
      .getAnimations()
      .find(
        (animation) => animation instanceof CSSTransition && animation.transitionProperty === "top",
      )
    if (!slide?.effect) throw new Error("Expected a sliding outline highlight")
    slide.pause()
    slide.currentTime = Number(slide.effect.getTiming().duration) / 2
    return node.getBoundingClientRect().top
  })
  expect(midpoint).toBeGreaterThan(initial)
  expect(midpoint).toBeLessThan(target)
  await expect(second).toHaveCSS("background-image", "none")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(marker).not.toHaveAttribute("data-visible", "")
})

test("a registered Solid island mounts from a Next RSC document after activation", async ({
  page,
}) => {
  await page.goto(origin + "/guide/preview")
  await expect(page.getByText("Press the counter to increase its displayed value.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Solid count 0" })).toHaveCount(0)
  await page.getByRole("button", { name: "Open Solid counter" }).click()
  await page.getByRole("button", { name: "Solid count 0" }).click()
  await expect(page.getByRole("button", { name: "Solid count 1" })).toBeVisible()
})

test("Next serves real Vue markup and hydrates it only on activation while Svelte stays lazy", async ({
  browser,
  page,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const fallback = await context.newPage()
    await fallback.goto(origin + "/guide/preview")
    await expect(fallback.locator('[data-docs-ssr-adapter="vue-counter"] button')).toHaveText(
      "Vue count 0",
    )
    await expect(fallback.getByText("The Svelte counter updates after each press.")).toBeVisible()
  } finally {
    await context.close()
  }
  const errors: string[] = []
  page.on("console", (event) => {
    if (event.type() === "warning" || event.type() === "error") errors.push(event.text())
  })
  await page.goto(origin + "/guide/preview")
  const vue = page.getByRole("button", { name: "Vue count 0" })
  await expect(vue).toBeVisible()
  const original = await vue.elementHandle()
  await vue.click()
  await expect(vue).toBeVisible()
  await page.getByRole("button", { name: "Open Vue counter" }).press("Enter")
  await expect(vue).toBeFocused()
  expect(
    await original!.evaluate(
      (node) => node === document.querySelector('[data-docs-ssr-adapter="vue-counter"] button'),
    ),
  ).toBe(true)
  await vue.click()
  await expect(page.getByRole("button", { name: "Vue count 1" })).toBeVisible()
  expect(
    errors.filter((message) => /hydration.*mismatch|Minified React error #418/i.test(message)),
  ).toEqual([])
  await expect(page.getByRole("button", { name: "Svelte count 0" })).toHaveCount(0)
  await page.getByRole("button", { name: "Open Svelte counter" }).click()
  await page.getByRole("button", { name: "Svelte count 0" }).click()
  await expect(page.getByRole("button", { name: "Svelte count 1" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Open Solid counter" })).toBeVisible()
})

test("compiled bindings drive tabs, variants and shareable URLs in React", async ({
  browser,
  page,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const fallback = await context.newPage()
    await fallback.goto(origin + "/guide/runtime")
    await expect(fallback.getByText("Node reads the configuration.")).toBeVisible()
    await expect(fallback.getByText("Bun reads the configuration.")).toBeHidden()
  } finally {
    await context.close()
  }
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
  page.on("request", (request) => {
    if (request.url().includes("/api/agent/guide/start")) references++
  })
  await page.goto(origin + "/guide/reference")
  expect(references).toBe(0)
  await page.getByRole("button", { name: "Preview Installation guide" }).press("Enter")
  await expect(
    page.locator("pre").filter({ hasText: "This content is compiled by Docs SDK" }),
  ).toContainText("npm install @docs-sdk-dev/next")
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
  await expectReferencePackageManager(page, origin)
})

test("Next emits bounded hints for its fixed public profile before activation", async ({
  page,
  request,
}) => {
  const loaded = new Set<string>()
  page.on("request", (event) => {
    if (event.url().includes("/resource-assets/")) loaded.add(event.url())
  })
  await page.goto(origin + "/guide/profiles")
  await expect
    .poll(
      () => [...loaded].filter((path) => path.includes("/plain/") && path.endsWith(".js")).length,
    )
    .toBe(1)
  await expect(page.getByRole("button", { name: "Plain profile" })).toHaveCount(0)
  await expect(
    page.locator('head link[rel="modulepreload"][href*="/resource-assets/profile-fixture/plain/"]'),
  ).toHaveCount(1)
  expect([...loaded].some((path) => path.includes("/accent/"))).toBe(false)
  const plan = await request.get(origin + "/api/island-preloads/guide/profiles", {
    headers: { "sec-purpose": "prefetch" },
  })
  expect(plan.ok()).toBe(true)
  expect((await plan.json()).files.map(({ href }: { href: string }) => href)).toEqual([
    new URL([...loaded][0]!).pathname,
  ])
  for (const path of ["/private/guide/confidential", "/guide/profile-variants"])
    expect(
      (await request.get(origin + "/api/island-preloads" + path, cookie(privateToken))).status(),
    ).toBe(404)
})

test("Next warms bounded public island resources on adjacent link focus", async ({ page }) => {
  await page.goto(origin + "/guide/start")
  const next = page
    .getByRole("navigation", { name: "Pages", exact: true })
    .getByRole("link", { name: "Next Build profiles", exact: true })
  await expect(next).toHaveAttribute("rel", "next")
  const plan = page.waitForResponse((response) =>
    response.url().endsWith("/api/island-preloads/guide/profiles"),
  )
  await next.focus()
  expect((await plan).ok()).toBe(true)
  await expect(
    page.locator('head link[rel="modulepreload"][href*="/resource-assets/profile-fixture/plain/"]'),
  ).toHaveCount(1)
  await expect(page).toHaveURL(/\/guide\/start$/)
  await next.press("Enter")
  await expect(page.getByRole("heading", { name: "Build profiles" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Plain profile" })).toHaveCount(0)
})

test("Next ships only selected profile scripts, styles and source with the traced publication", async ({
  page,
  request,
}) => {
  test.setTimeout(90_000)
  const loaded = new Set<string>()
  page.on("request", (event) => {
    const path = new URL(event.url()).pathname
    if (path.startsWith("/resource-assets/")) loaded.add(path)
  })
  const navigation = await page.goto(origin + "/guide/profile-variants")
  expect(await navigation!.text()).not.toMatch(
    /<link[^>]*rel="modulepreload"[^>]*\/resource-assets\//,
  )
  const activate = page.getByRole("button", { name: "Run example", exact: true })
  await expect(page.getByText("Activate the plain profile to see the example.")).toBeVisible()
  await expect(activate).toBeVisible()
  await expect
    .poll(
      () => [...loaded].filter((path) => path.includes("/plain/") && path.endsWith(".js")).length,
    )
    .toBe(1)
  await expect(page.getByRole("button", { name: "Plain profile" })).toHaveCount(0)
  await activate.click()
  await page.getByRole("button", { name: "Plain profile" }).click()
  await expect(page.getByRole("button", { name: "Plain activated" })).toBeVisible()
  expect([...loaded].some((path) => path.includes("/accent/"))).toBe(false)
  await page.getByRole("tab", { name: "Accent" }).click()
  await expect(page.getByText("Activate the accent profile to see the example.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Plain activated" })).toHaveCount(0)
  expect([...loaded].some((path) => path.includes("/accent/"))).toBe(false)
  let releaseCss!: () => void
  const cssReady = new Promise<void>((resolve) => {
    releaseCss = resolve
  })
  await page.route(/[/]accent[/].+[.]css$/, async (route) => {
    await cssReady
    await route.continue()
  })
  await activate.focus()
  await expect
    .poll(() => [...loaded].some((path) => path.includes("/accent/") && path.endsWith(".css")))
    .toBe(true)
  await expect(page.getByRole("button", { name: "Accent profile" })).toHaveCount(0)
  await activate.click()
  await expect(page.getByText("Activate the accent profile to see the example.")).toBeVisible()
  await expect(page.getByRole("button", { name: "Accent profile" })).toHaveCount(0)
  releaseCss()
  const accented = page.getByRole("button", { name: "Accent profile" })
  await expect(accented).toHaveCSS("color", "rgb(102, 51, 153)")
  const css = [...loaded].find((path) => path.includes("/accent/") && path.endsWith(".css"))!
  expect(css).toBeTruthy()
  const response = await request.get(origin + css)
  expect(response.headers()["content-type"]).toContain("text/css")
  expect(
    (
      await request.get(origin + css, { headers: { "if-none-match": response.headers().etag! } })
    ).status(),
  ).toBe(304)
  await page.getByText("Example source", { exact: true }).click()
  await expect(page.locator("details[open] code")).toContainText('import "./accent.css"')
  expect([...loaded].some((path) => path.endsWith(".svg"))).toBe(true)
  expect(
    (await request.get(origin + "/resource-assets/profile-fixture/unused/missing.js")).status(),
  ).toBe(404)
})

test("Next selects the requested Context before speculative profile loading", async ({ page }) => {
  const paths: string[] = []
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname
    if (path.startsWith("/resource-assets/")) paths.push(path)
  })
  await page.goto(origin + "/guide/profile-variants?ctx.exampleStyle=accent")
  await expect(page.getByText("Activate the accent profile to see the example.")).toBeVisible()
  await page.getByRole("button", { name: "Run example", exact: true }).focus()
  await expect
    .poll(() => paths.some((path) => path.includes("/accent/") && path.endsWith(".js")))
    .toBe(true)
  expect(paths.some((path) => path.includes("/plain/"))).toBe(false)
})

test("authored tabs preserve their server fallback and activate the matching heading", async ({
  browser,
  page,
}) => {
  const staticBrowser = await browser.newContext({ javaScriptEnabled: false })
  try {
    const staticPage = await staticBrowser.newPage()
    await staticPage.goto(origin + "/guide/reference")
    await expect(staticPage.getByText("The default configuration is ready to use.")).toBeVisible()
    await expect(staticPage.locator("#overrides")).toBeVisible()
  } finally {
    await staticBrowser.close()
  }

  await page.goto(origin + "/guide/reference#overrides")
  const advanced = page.getByRole("tab", { name: "Advanced" })
  await expect(advanced).toHaveAttribute("aria-selected", "true")
  await expect(page.locator("#overrides")).toBeVisible()
  await advanced.press("ArrowLeft")
  await expect(page.getByRole("tab", { name: "Defaults" })).toHaveAttribute("aria-selected", "true")
  await expect(page.getByText("The default configuration is ready to use.")).toBeVisible()
})

test("Next renders Twoslash types prepared with its publication for pointer and keyboard readers", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin })
  await page.goto(origin + "/guide/types")
  const block = page.locator("pre[data-docs-twoslash]")
  await expect(block).toContainText("^ const label: string")
  const tooltip = page.getByRole("tooltip")
  const latest = block.locator('[data-docs-type="const latest: Release"]').first()
  await latest.scrollIntoViewIfNeeded()
  await latest.hover()
  await expect(tooltip).toHaveText("const latest: Release")
  await page.mouse.move(0, 0)
  await expect(tooltip).toBeHidden()

  const identifiers = block.locator("[data-docs-type]")
  await block.focus()
  await page.keyboard.press("Tab")
  await expect(identifiers.first()).toBeFocused()
  await expect(tooltip).toHaveText((await identifiers.first().getAttribute("data-docs-type"))!)
  await page.keyboard.press("ArrowRight")
  await expect(identifiers.nth(1)).toBeFocused()
  await expect(identifiers.nth(1)).toHaveAttribute("aria-describedby", "docs-code-tooltip")

  await page.getByRole("button", { name: "Copy code" }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'interface Release {\n  version: string\n}\nconst latest: Release = { version: "1.0.0" }\nconst label = `v${latest.version}`',
  )
})

test("the Islands shell docks its header below the banner and keeps Ask AI off the footer", async ({
  page,
}) => {
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!
  const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
    a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme })
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport)
      await page.goto(origin + "/guide/start")
      const theme = colorScheme === "dark" ? "Dark" : "Light"
      await page
        .getByRole("group", { name: "Appearance" })
        .getByRole("button", { name: theme })
        .click()
      await expect(page.locator("html")).toHaveAttribute("data-docs-theme", colorScheme)
      await expect(page.locator(".docs-banner")).toBeVisible()
      const banner = await box(".docs-banner")
      const header = await box(".bar")
      expect(header.y).toBeGreaterThanOrEqual(banner.y + banner.height)
      if (viewport.width > 760) {
        // The docked header and its brand sit inside the sidebar panel, below the banner.
        const sidebar = await box(".layout > .ui-sidebar-rail")
        expect(header.y).toBeCloseTo(sidebar.y, 0)
        expect((await box(".bar .brand")).y).toBeGreaterThan(sidebar.y)
      }
      const ask = page.getByRole("button", { name: "Ask AI" })
      await expect(ask).toBeVisible()
      const appearance = await box(".site-footer .footer-appearance")
      expect(overlaps((await ask.boundingBox())!, appearance)).toBe(false)
    }
  }
  await page
    .getByRole("group", { name: "Appearance" })
    .getByRole("button", { name: "System" })
    .click()
})

test("React theme plugins add a banner, page actions, image zoom and Ask AI to Next pages", async ({
  page,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], { origin })
  await page.goto(origin + "/guide/types")

  // Page actions copy the published Markdown.
  const actions = page.locator('[data-docs-page-region="outline"] [data-docs-page-actions]')
  await actions.getByRole("button", { name: "Copy page" }).click()
  await expect(actions.getByRole("button", { name: "Copied" })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("# Types in code")

  // Image zoom opens the image in a dialog and returns focus when it closes.
  const zoom = page.getByRole("button", {
    name: "Enlarge image: The release flow from writing to reading",
  })
  await zoom.focus()
  await page.keyboard.press("Enter")
  const dialog = page.getByRole("dialog", { name: "The release flow from writing to reading" })
  await expect(dialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(dialog).toBeHidden()
  await expect(zoom).toBeFocused()

  // Ask AI sends the question with the page's edition and links the matching sections.
  await page.getByRole("button", { name: "Ask AI" }).click()
  const ask = page.getByRole("dialog", { name: "Ask the documentation" })
  const request = page.waitForRequest((request) => request.url().endsWith("/api/ask"))
  await ask.getByRole("textbox").fill("types in code")
  await ask.getByRole("button", { name: "Ask", exact: true }).click()
  expect((await request).postDataJSON()).toMatchObject({ question: "types in code" })
  await expect(ask).toContainText("These sections match")
  await expect(ask.getByRole("link", { name: /Types in code/ }).first()).toHaveAttribute(
    "href",
    /\/guide\/types\//,
  )
  await page.keyboard.press("Escape")

  // A dismissed banner stays hidden on the next page, without a flash.
  const banner = page.getByRole("region", { name: "Announcement" })
  await expect(banner).toContainText("This example runs every opt-in plugin.")
  await banner.getByRole("button", { name: "Dismiss announcement" }).click()
  await expect(banner).toBeHidden()
  await page.goto(origin + "/guide/start")
  await expect(page.locator("[data-docs-banner]")).toBeHidden()
})
