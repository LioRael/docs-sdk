import { installPacked, packedRelease } from "./packed-install.js"
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { once } from "node:events"
import { createServer } from "node:http"
import { createInterface } from "node:readline"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { gzipSync } from "node:zlib"
import { createProject } from "create-docs-sdk"
import { createPersistenceRuntime } from "@docs-sdk-dev/core/context"
import { createCookiePersistenceAdapter } from "@docs-sdk-dev/web/persistence"

const root = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), "docs-framework-install-"))
const sdk = ["reader", "core", "web", "react", "next", "node", "cli"]
const solidSdk = [
  ...sdk.filter((name) => name !== "react" && name !== "next"),
  "solid",
  "site",
  "typescript",
]

const mounted = "/manual"
const canonical = "https://docs.example.test" + mounted
const crawler = { "user-agent": "Twitterbot/1.0" }
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVQImWNgAAAAAgABIZgxMwAAAABJRU5ErkJggg==",
  "base64",
)
const persistenceId = "docs.test.framework-parity"
function preferenceCookie() {
  let cookie = ""
  const runtime = createPersistenceRuntime({
    projectId: persistenceId,
    adapters: [
      createCookiePersistenceAdapter({
        readCookie: () => "",
        writeCookie: (value) => {
          cookie = value.split(";")[0]!
        },
      }),
    ],
  })
  runtime
    .bind({ id: "readingDensity", policy: "cookie", validate: (value) => value })
    .set("compact")
  runtime.dispose()
  assert.ok(cookie)
  return cookie
}
function run(executable: string, args: string[], cwd: string) {
  return execFileSync(executable, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  })
}

async function withHost(
  project: string,
  args: string[],
  exercise: (origin: string) => Promise<void>,
) {
  const child = spawn(process.execPath, args, {
    cwd: project,
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  })
  const closed = once(child, "close")
  const timer = setTimeout(() => child.kill(), 65_000)
  try {
    for await (const line of createInterface({ input: child.stdout })) {
      const origin = line.match(/http:\/\/(?:localhost|127\.0\.0\.1):\d+/)?.[0]
      if (origin) return await exercise(origin)
    }
    assert.fail("The installed host exited before listening")
  } finally {
    clearTimeout(timer)
    child.kill()
    await closed
  }
}

async function withSolidOutput(project: string, exercise: (origin: string) => Promise<void>) {
  const root = join(project, "dist/site")
  const server = createServer((request, response) => {
    const path = new URL(request.url!, "http://localhost").pathname
    const file = resolve(root, "." + (path.endsWith("/") ? path + "index.html" : path))
    if (!file.startsWith(root + "/")) return response.writeHead(404).end()
    const type = path.endsWith(".js")
      ? "text/javascript"
      : path.endsWith(".css")
        ? "text/css"
        : path.endsWith(".txt")
          ? "text/plain"
          : path.endsWith("/")
            ? "text/html"
            : "application/octet-stream"
    void readFile(file).then(
      (body) => response.writeHead(200, { "content-type": type }).end(body),
      () => response.writeHead(404).end(),
    )
  })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  try {
    const address = server.address()
    assert.ok(address && typeof address === "object")
    await exercise("http://127.0.0.1:" + address.port)
  } finally {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    )
  }
}

async function verifyInstalledAccess(project: string, framework: "solid" | "react" | "next") {
  const config = join(project, "docs.config.ts")
  await writeFile(
    join(project, "fixture-access.mjs"),
    `
    import { defineAccess } from "@docs-sdk-dev/core/access"
    export const access = defineAccess({
      context: request => ({ allowed: request.headers.get("x-fixture-member") === "member" }),
      policies: { member: ({ allowed }) => allowed },
    })
  `,
  )
  await writeFile(
    config,
    'import { access } from "./fixture-access.mjs"\n' +
      (await readFile(config, "utf8")).replace("defineConfig({", "defineConfig({ access,"),
  )
  await writeFile(
    join(project, "content/guide/access-fixture.md"),
    `---
access: member
---

# Scoped inspection

## Private inspection marker

The authorization fixture contains a private inspection marker.
`,
  )
  const productsFile = join(project, "content/navigation/products.navigation.ts")
  const publicProducts = await readFile(productsFile, "utf8")
  const memberProducts = publicProducts.replace(
    /\]\)\s*$/,
    `nav.group("Internal", [
        nav.group("Handbook", [nav.document("guide/access-fixture")], { id: "handbook", role: "section" }),
      ], { id: "member", role: "product" }),
    ])`,
  )
  assert.notEqual(memberProducts, publicProducts)
  await writeFile(productsFile, memberProducts)
  run(
    process.execPath,
    [
      "node_modules/@docs-sdk-dev/cli/dist/cli.js",
      "prepare-web",
      "--private-output",
      ".docs-sdk/fixture-private.json",
    ],
    project,
  )
  await writeFile(
    join(project, "check-access.mjs"),
    `
    import assert from "node:assert/strict"
    import { readFile } from "node:fs/promises"
    import { doc, projectReadingChoices } from "@docs-sdk-dev/reader"
    import { openWebPublicationView } from "@docs-sdk-dev/node/publication"
    import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
    import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
    import { access } from "./fixture-access.mjs"

    const { manifest } = JSON.parse(await readFile(".docs-sdk/web-publication.json", "utf8"))
    const identity = doc("guide/access-fixture")
    const scope = headers => openWebPublicationView(".docs-sdk/fixture-private.json", access,
      new Request("https://fixture.test/guide/access-fixture/", { headers }), manifest.buildRevision).then(createCompiledPublication)
    const [anonymous, member] = await Promise.all([scope(), scope({ "x-fixture-member": "member" })])
    assert.equal(anonymous.reader.resolve(identity).status, "not-found")
    assert.equal(await anonymous.reader.read(identity), null)
    assert.equal(anonymous.reader.outline(identity, "full"), null)
    assert.deepEqual(await anonymous.search("private inspection marker"), [])
    assert.equal(member.reader.resolve(identity).status, "exact")
    assert.match((await member.reader.read(identity)).markdown, /private inspection marker/)
    assert.deepEqual(member.reader.outline(identity, "full").map(item => item.anchor), ["private-inspection-marker"])
    assert.ok((await member.search("private inspection marker")).some(hit => hit.route.startsWith("/guide/access-fixture/")))
    assert.ok(!JSON.stringify(anonymous.manifest.navigationViews).includes("products/member"))
    assert.ok(!projectReadingChoices(anonymous.manifest.dimensionDeclarations).product.values.includes("products/member"))
    assert.ok(projectReadingChoices(member.manifest.dimensionDeclarations).product.values.includes("products/member"))
    assert.deepEqual(await anonymous.search("private inspection marker", { product: "products/member" }), [])
    assert.deepEqual(await member.search("private inspection marker", { product: "products/guide" }), [])
    assert.ok((await member.search("private inspection marker", { product: "products/member" }))
      .some(hit => hit.route === "/guide/access-fixture/#private-inspection-marker"))
    ${
      framework === "solid"
        ? `
      const { createComponent } = await import("solid-js")
      const { renderToStream } = await import("@solidjs/web")
      const { DocsProvider } = await import("@docs-sdk-dev/solid")
      const { Document } = await import("@docs-sdk-dev/solid/document")
      const runtime = createDocsRuntime({ reader: member })
      const html = await renderToStream(() => createComponent(DocsProvider, { runtime, get children() {
        return Document.Root({ identity, get children() { return [Document.Title(), Document.Content()] } })
      } }), { noScripts: true })
      assert.match(html, /Scoped inspection/)
      assert.match(html, /private inspection marker/)
      const { DocsEmbed, DocsPanel } = await import("@docs-sdk-dev/solid/experience")
      const { SearchDialog } = await import("@docs-sdk-dev/solid/search-dialog")
      const { DocsAccess } = await import("@docs-sdk-dev/solid/access")
      const controls = await renderToStream(() => [
        createComponent(SearchDialog, { label: "Search installed docs", endpoint: "/search" }),
        createComponent(DocsAccess, { status: "denied", denied: "/plans" }),
      ], { noScripts: true })
      assert.match(controls, /Search installed docs/)
      assert.ok(controls.includes('href="/plans"'))
      const renderSurface = runtime => renderToStream(
        () => createComponent(DocsProvider, { runtime, get children() {
          return [
            createComponent(DocsPanel, { identity, anchorPrefix: "panel" }),
            createComponent(DocsEmbed, { identity, anchorPrefix: "embed" }),
          ]
        } }), { noScripts: true })
      const surfaces = await renderSurface(runtime)
      assert.match(surfaces, /id="panel:private-inspection-marker"/)
      assert.match(surfaces, /id="embed:private-inspection-marker"/)
      assert.doesNotMatch(await renderSurface(createDocsRuntime({ reader: anonymous })), /private inspection marker/)
    `
        : `
      const { createElement } = await import("react")
      const { renderToStaticMarkup } = await import("react-dom/server")
      const { Document } = await import("@docs-sdk-dev/react/server")
      const render = reader => renderToStaticMarkup(createElement(Document.Root, {
        identity, runtime: createDocsRuntime({ reader }),
        children: ({ document }) => createElement(Document.Title, { document }),
      }))
      assert.match(render(member), /Scoped inspection/)
      assert.equal(render(anonymous), "")
      const { DocsProvider } = await import("@docs-sdk-dev/react/client")
      const { DocsEmbed, DocsPanel } = await import("@docs-sdk-dev/react/experience")
      const { SearchDialog } = await import("@docs-sdk-dev/react/search-dialog")
      const { DocsAccess } = await import("@docs-sdk-dev/react/access")
      assert.match(renderToStaticMarkup(createElement(SearchDialog, { label: "Search installed docs", endpoint: "/search" })), /Search installed docs/)
      assert.ok(renderToStaticMarkup(createElement(DocsAccess, { status: "denied", denied: "/plans" })).includes('href="/plans"'))
      const renderSurface = reader => renderToStaticMarkup(
        createElement(DocsProvider, { runtime: createDocsRuntime({ reader }) },
          createElement(DocsPanel, { identity, anchorPrefix: "panel" }),
          createElement(DocsEmbed, { identity, anchorPrefix: "embed" }),
        ),
      )
      const surfaces = renderSurface(member)
      assert.match(surfaces, /data-docs-anchor-prefix="panel"/)
      assert.match(surfaces, /data-docs-anchor-prefix="embed"/)
      assert.match(surfaces, /Scoped inspection/)
      assert.doesNotMatch(renderSurface(anonymous), /Scoped inspection/)
    `
    }
  `,
  )
  run(process.execPath, ["check-access.mjs"], project)
}

const frameworks = ["solid", "react", "next"] as const
const initialScriptBudgets = { solid: 50_000, react: 250_000, next: 350_000 }
const requested = process.argv.slice(2)
assert.ok(
  requested.every((name) => frameworks.some((framework) => framework === name)),
  "Expected a host name",
)
const hosts = frameworks.filter((framework) => !requested.length || requested.includes(framework))
const browser =
  process.env.DOCS_FRAMEWORK_BROWSER === "1"
    ? await (await import("@playwright/test")).chromium.launch()
    : undefined
async function exerciseBrowser(origin: string, route: string, base = "") {
  if (!browser) return
  const { expect } = await import("@playwright/test")
  const staticContext = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await staticContext.newPage()
    await page.goto(origin + base + route)
    const heading = page.getByRole("heading", { name: "Shared capability fixture", exact: true })
    await expect(heading).toBeVisible()
    await expect(
      page.getByText("This text is rendered by the packed third-party extension."),
    ).toBeVisible()
    await expect(page.locator('[data-packed-theme="field"]')).toBeVisible()
    await expect
      .poll(() =>
        page
          .locator("html")
          .evaluate((root) =>
            getComputedStyle(root).getPropertyValue("--docs-color-accent").trim(),
          ),
      )
      .toBe("#527")
    await page.getByRole("link", { name: "Verified field notes", exact: true }).first().click()
    await expect(page).toHaveURL(/#verification$/)
    await expect(page.locator("p#verification")).toBeVisible()
    const nested = page.getByRole("link", { name: "Stable nested anchor", exact: true }).first()
    await nested.click()
    await expect(page).toHaveURL(/#stable-nested-anchor$/)
    await expect(page.locator("#stable-nested-anchor")).toBeVisible()
    const report = page.getByRole("link", { name: "Download the fixture report", exact: true })
    const href = await report.evaluate((link) => (link as HTMLAnchorElement).href)
    assert.equal(new URL(href).pathname, base + "/resource-assets/framework-parity/report.txt")
    const download = await page.request.get(href)
    assert.equal(download.status(), 200)
    assert.equal(await download.text(), "The same published asset for each host.\n")
  } finally {
    await staticContext.close()
  }
  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.goto(origin + base + route)
    await page.getByRole("tab", { name: "Second", exact: true }).click()
    await expect(page.getByText("The second panel remains addressable.")).toBeVisible()
    await expect(page.getByRole("tab", { name: "Second", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await expect(page).toHaveURL(/ctx\.inputMethod=second/)
    const errors: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    await page.getByRole("tab", { name: "Compact version", exact: true }).click()
    await expect(page.getByText("Compact reading preference.")).toBeVisible()
    await page.goto(origin + base + route)
    await expect(page.getByRole("tab", { name: "Compact version", exact: true })).toHaveAttribute(
      "aria-selected",
      "true",
    )
    await expect(page).toHaveURL(origin + base + route)
    assert.deepEqual(errors, [])
    await page
      .getByRole("button", { name: /^Search/ })
      .first()
      .click()
    const dialog = page.getByRole("dialog")
    const query = dialog.getByRole("combobox", { name: /search (query|documentation)/i })
    await expect(query).toBeFocused()
    await query.fill("install the reader")
    await expect(
      dialog
        .getByRole("option", { name: /Shared capability fixture.*Install the reader/i })
        .first(),
    ).toBeVisible()
  } finally {
    await context.close()
  }
}

async function exerciseProductNavigation(origin: string, base = "") {
  if (!browser) return
  const { expect } = await import("@playwright/test")
  const path = base + "/guide/capability/"
  const support = base + "/support/faq/"
  const staticContext = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await staticContext.newPage()
    await page.goto(origin + path)
    const sections = page.getByRole("navigation", { name: "Documentation sections" })
    await expect(sections.getByRole("link", { name: "Learn" })).toHaveAttribute(
      "href",
      base + "/guide/introduction/",
    )
    const product = page.locator("details[data-docs-products-fallback] > summary:visible").first()
    await product.click()
    const reference = page.getByRole("link", { name: "Reference", exact: true })
    await expect(reference.first()).toBeVisible()
    await expect(reference.first()).toHaveAttribute("href", support)
    await product.click()
    await sections.getByRole("link", { name: "Author", exact: true }).click()
    await expect(page).toHaveURL(origin + base + "/guide/author/")
  } finally {
    await staticContext.close()
  }

  const context = await browser.newContext()
  try {
    const page = await context.newPage()
    await page.goto(origin + path)
    await page
      .getByRole("button", { name: /^Search/ })
      .first()
      .click()
    const dialog = page.getByRole("dialog")
    const query = dialog.getByRole("combobox", { name: /search (query|documentation)/i })
    await query.fill("install the reader")
    await expect(
      dialog.getByRole("option", { name: /Shared capability fixture/ }).first(),
    ).toBeVisible()
    await expect(dialog.getByRole("option", { name: /Reference FAQ/ })).toHaveCount(0)
    const scope = dialog.getByRole("button", { name: "Guide", exact: true })
    await expect(scope).toHaveAttribute("aria-pressed", "true")
    await scope.click()
    await expect(dialog.getByRole("option", { name: /Reference FAQ/ }).first()).toBeVisible()
    await page.keyboard.press("Escape")

    const trigger = page.getByRole("button", { name: "Guide product", exact: true }).first()
    await trigger.focus()
    await trigger.press("ArrowDown")
    await page.getByRole("link", { name: "Reference", exact: true }).click()
    await expect(page).toHaveURL(origin + support)
    await expect(page.getByRole("heading", { name: "Reference FAQ", exact: true })).toBeVisible()
    const selectedProduct = () =>
      page.evaluate(() =>
        Object.values(localStorage).some((value) => value.includes("products/reference")),
      )
    await expect.poll(selectedProduct).toBe(true)
    await page.reload()
    await expect.poll(selectedProduct).toBe(true)
    const sections = page.getByRole("navigation", { name: "Documentation sections" })
    await expect(sections.getByRole("link", { name: "Help" })).toBeVisible()
    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.locator(".bar .docs-product-sections")).toBeHidden()
    const drawer = page.locator("details.nav-mobile")
    await drawer.locator(":scope > summary").click()
    await expect(
      drawer
        .getByRole("navigation", { name: "Documentation sections" })
        .getByRole("link", { name: "Help" }),
    ).toBeVisible()
    await drawer.getByRole("button", { name: "Reference product", exact: true }).click()
    await expect(drawer.getByRole("link", { name: "Guide", exact: true })).toBeVisible()
  } finally {
    await context.close()
  }
}

async function verifyMetadata(origin: string) {
  const page = await fetch(origin + mounted + "/guide/author/", {
    headers: crawler,
    redirect: "manual",
  })
  assert.equal(page.status, 200)
  const html = await page.text()
  const head = html.split("</head>")[0]!
  assert.equal(head.match(/<title>/g)?.length, 1)
  assert.match(head, /<title>Independent native authoring · Packed guide<\/title>/)
  assert.ok(head.includes(`rel="canonical" href="${canonical}/guide/author/"`))
  assert.match(head, /name="description" content="A packed web host\."/)
  assert.match(head, /name="robots" content="noindex"/)
  assert.match(head, /property="og:title" content="Independent native authoring"/)
  assert.match(head, /name="twitter:card" content="summary_large_image"/)
  assert.match(html, /type="application\/ld\+json"/)
  const imageUrl = head.match(/property="og:image" content="([^"]+)"/)?.[1]
  assert.ok(imageUrl?.startsWith(canonical + "/resource-assets/metadata/"))
  const imagePath = new URL(imageUrl!).pathname
  const image = await fetch(origin + imagePath)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get("content-type"), "image/png")
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), png)
  assert.equal((await fetch(origin + imagePath, { method: "HEAD" })).status, 200)
  assert.equal((await fetch(origin + imagePath.replace(/[^/]+$/, "unknown.png"))).status, 404)
  const sitemap = await fetch(origin + mounted + "/sitemap.xml")
  assert.equal(sitemap.status, 200)
  assert.match(sitemap.headers.get("content-type") ?? "", /^application\/xml/)
  const xml = await sitemap.text()
  assert.ok(xml.includes(`<loc>${canonical}/guide/introduction/</loc>`))
  assert.ok(!xml.includes(`${canonical}/guide/author/`))
  const robots = await fetch(origin + mounted + "/robots.txt")
  assert.equal(robots.status, 200)
  assert.ok((await robots.text()).includes(`Sitemap: ${canonical}/sitemap.xml`))
  assert.equal((await fetch(origin + mounted + "/guide/no-such-document/")).status, 404)
  return html
}

async function verifyGeneratedImage(origin: string, project: string) {
  const page = await fetch(origin + mounted + "/guide/package-counter/", { headers: crawler })
  assert.equal(page.status, 200)
  const head = (await page.text()).split("</head>")[0]!
  const url = head.match(/property="og:image" content="([^"]+)"/)?.[1]
  assert.ok(url?.startsWith(canonical + "/resource-assets/metadata/og/"))
  const path = new URL(url!).pathname
  const publication = JSON.parse(
    await readFile(join(project, ".docs-sdk/web-publication.json"), "utf8"),
  ) as { og: { entries: { path: string }[] }; resources: Record<string, unknown> }
  const relative = path.slice(mounted.length + 1)
  assert.ok(publication.og.entries.some((entry) => entry.path === relative))
  assert.ok(!Object.hasOwn(publication.resources, relative))
  const images = await Promise.all([
    fetch(origin + path, { redirect: "manual" }),
    fetch(origin + path, { redirect: "manual" }),
  ])
  const results = await Promise.all(
    images.map(async (image) => {
      assert.equal(image.status, 200)
      assert.equal(image.headers.get("content-type"), "image/png")
      return Buffer.from(await image.arrayBuffer())
    }),
  )
  assert.deepEqual(results[0], results[1])
  assert.equal(results[0]!.toString("ascii", 12, 16), "IHDR")
  assert.equal(results[0]!.readUInt32BE(16), 1200)
  assert.equal(results[0]!.readUInt32BE(20), 630)
  const etag = images[0]!.headers.get("etag")
  assert.ok(etag)
  assert.equal(
    (await fetch(origin + path, { method: "HEAD", headers: { "if-none-match": etag } })).status,
    304,
  )
}

try {
  const packed = packedRelease(scratch)
  const archives = new Map(packed.map(({ name, file }) => [name, file]))
  const tarballs = new Map(packed.map(({ name, file }) => [name.split("/").at(-1)!, file]))
  const fieldNotes = join(scratch, "field-notes-extension")
  await cp(join(root, "tests/fixtures/content-extension"), fieldNotes, { recursive: true })
  const fieldNotesManifest = join(fieldNotes, "package.json")
  const fieldNotesPackage = JSON.parse(await readFile(fieldNotesManifest, "utf8")) as {
    peerDependencies: Record<string, string>
  }
  const sdkVersion = packed.find(({ name }) => name === "@docs-sdk-dev/core")!.version
  fieldNotesPackage.peerDependencies["@docs-sdk-dev/core"] = sdkVersion
  await writeFile(fieldNotesManifest, JSON.stringify(fieldNotesPackage))
  const extensionPack = run(
    "npm",
    ["pack", "--silent", "--pack-destination", scratch, fieldNotes],
    root,
  ).trim()
  const extensionTarball = join(scratch, extensionPack)
  const [fixtureExtension] = Object.values<{ filename: string }>(
    JSON.parse(
      run(
        "npm",
        ["pack", "--json", "--pack-destination", scratch],
        join(root, "tests/fixtures/content-dx-package"),
      ),
    ),
  )
  const extension = join(scratch, "island-extension")
  await mkdir(extension)
  await writeFile(
    join(extension, "package.json"),
    JSON.stringify({
      name: "docs-island-fixture",
      version: "1.0.0",
      type: "module",
      exports: "./index.js",
    }),
  )
  await writeFile(
    join(extension, "index.js"),
    `
    import { defineComponent } from "@docs-sdk-dev/core"
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    import { createIslandLoader, defineIslandAdapter } from "@docs-sdk-dev/web/island-adapter"
    export const extension = defineExtension({ id: "fixture/island", version: "1", components: [defineComponent({
      name: "ExternalPreview", web: "site/preview.js", activation: "manual", preload: "intent", markdown: () => "Portable preview.",
    })] })
    const adapter = defineIslandAdapter({ id: extension.id, mount() { return { dispose() {} } } })
    export const install = (load, resources) => createIslandLoader(adapter, load, { resources })
  `,
  )
  const [packedExtension] = Object.values<{ filename: string }>(
    JSON.parse(run("npm", ["pack", "--json", "--pack-destination", scratch], extension)),
  )
  for (const framework of hosts.filter((framework) => framework !== "solid")) {
    const project = join(scratch, framework)
    await mkdir(project)
    await writeFile(
      join(project, "package.json"),
      JSON.stringify({ private: true, type: "module" }),
    )
    const packages =
      framework === "react"
        ? ["react", "web", "core", "reader"]
        : sdk.filter((name) => name !== "cli")
    await writeFile(
      join(project, "index.ts"),
      framework === "react"
        ? 'import { DocsPage, defineTheme } from "@docs-sdk-dev/react/server"; export { DocsPage, defineTheme };'
        : 'import { createDocs } from "@docs-sdk-dev/next/server"; import { buildPublication } from "@docs-sdk-dev/next/build"; export { createDocs, buildPublication };',
    )
    await writeFile(
      join(project, "capabilities.tsx"),
      `
      import { Document } from "@docs-sdk-dev/react/document"
      import { Document as BoundDocument } from "@docs-sdk-dev/react/document/client"
      import { Callout, Table } from "@docs-sdk-dev/react/content"
      import { CodeBlock, MediaZoom, createMediaZoomBehavior } from "@docs-sdk-dev/react/content/client"
      import { Feedback } from "@docs-sdk-dev/react/feedback"
      import { Reading } from "@docs-sdk-dev/react/reading"
      import { Outline } from "@docs-sdk-dev/react/outline"
      import { Search } from "@docs-sdk-dev/react/search"
      import { Navigation } from "@docs-sdk-dev/react/navigation"
      import { Dimension } from "@docs-sdk-dev/react/dimension-picker"
      export const sections = <Document.Root><Document.Title document={{title: "Installed"}} /></Document.Root>
      export const bound = <BoundDocument.Root identity="guide/author"><BoundDocument.Title /></BoundDocument.Root>
      export { Callout, Table, CodeBlock, MediaZoom, createMediaZoomBehavior, Feedback, Reading, Outline, Search, Navigation, Dimension }
    `,
    )
    installPacked(project, archives, [
      ...packages.map((name) => tarballs.get(name)!),
      join(scratch, packedExtension!.filename),
      "react@19.3.1",
      "react-dom@19.3.1",
      "@types/react@19.3.3",
      "@types/react-dom@19.3.0",
      ...(framework === "next" ? ["next@16.5.1"] : []),
    ])
    run(
      process.execPath,
      [
        resolve("node_modules/typescript/bin/tsc"),
        "--ignoreConfig",
        "--noEmit",
        "--strict",
        "--skipLibCheck",
        "--module",
        "NodeNext",
        "--target",
        "ES2023",
        "--jsx",
        "react-jsx",
        "index.ts",
        "capabilities.tsx",
      ],
      project,
    )
    const forbidden = [
      "solid-js",
      "@docs-sdk-dev/solid",
      "@docs-sdk-dev/site",
      "@docs-sdk-dev/cli",
      "@takumi-rs/core",
      "vite",
    ]
    if (framework === "react") forbidden.push("next", "@docs-sdk-dev/node", "@docs-sdk-dev/next")
    run(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import assert from "node:assert/strict"
      for (const name of ${JSON.stringify(forbidden)}) assert.throws(() => import.meta.resolve(name), { code: "ERR_MODULE_NOT_FOUND" })
      const { createElement } = await import("react")
      const { renderToStaticMarkup } = await import("react-dom/server")
      const { CopyCode } = await import("@docs-sdk-dev/react/copy")
      assert.match(renderToStaticMarkup(createElement(CopyCode, { text: "npm install example" })), /Copy code/)
      const { CodeBlock, createCodeBlockBehavior, Search, ThemeSwitcher } = await import("@docs-sdk-dev/react/client")
      const code = createCodeBlockBehavior(() => ({ value: "bun install" }))
      const markup = renderToStaticMarkup(createElement(CodeBlock.Root, { behavior: code }, createElement(CodeBlock.Content)))
      assert.ok(markup.includes("<code>bun install</code>"))
      assert.match(renderToStaticMarkup(createElement(ThemeSwitcher)), /aria-label="System"/)
      assert.equal(typeof Search.Item, "function")
      assert.match((await import("@docs-sdk-dev/react/theme")).appearanceScript, /docs-sdk:appearance/)
      const { DocsPage, Document, IslandResourceHints } = await import("@docs-sdk-dev/react/server")
      assert.equal(typeof DocsPage, "function")
      assert.equal(renderToStaticMarkup(createElement(Document.Title, { level: 3, document: { title: "Packed document" } })), "<h3>Packed document</h3>")
      const { readFile } = await import("node:fs/promises")
      const reader = JSON.parse(await readFile("node_modules/@docs-sdk-dev/reader/package.json", "utf8"))
      assert.deepEqual(reader.dependencies ?? {}, {})
      const hint = { revision: "packed", files: [{ href: "/packed-preview.js", kind: "module", bytes: 42 }] }
      const { createRegistry } = await import("@docs-sdk-dev/core/extensions")
      const { extension, install } = await import("docs-island-fixture")
      const [component] = createRegistry({ extensions: [extension] }).components
      assert.equal(component.preload, "intent")
      assert.equal(component.activation, "manual")
      let evaluations = 0
      const loader = install(async () => { evaluations++; return {} }, hint)
      assert.equal(loader.resources, hint)
      assert.equal(evaluations, 0)
      assert.equal(typeof await loader(), "function")
      assert.equal(evaluations, 1)
      const hints = renderToStaticMarkup(createElement("html", null, createElement("head"), createElement("body", null,
        createElement(IslandResourceHints, { candidates: [hint, hint] }))))
      assert.equal(hints.match(/rel="modulepreload" href="[/]packed-preview[.]js"/g)?.length, 1)
      const { renderIslandPreview } = await import("@docs-sdk-dev/web/island-preview")
      const preview = renderIslandPreview({ adapter: "example", revision: "packed", render: () => "<button>Example</button>" })
      assert.equal(preview.html, "<button>Example</button>")
      ${framework === "next" ? 'assert.equal(typeof (await import("@docs-sdk-dev/next/build")).buildPublication, "function")' : ""}
    `,
      ],
      project,
    )
    assert.ok(tarballs.has(framework))
    console.log("Verified independent " + framework + " tarball installation and types.")
  }
  for (const framework of hosts) {
    console.log("Building independent " + framework + " fixture.")
    const project = join(scratch, "starter-" + framework)
    await createProject(project, { framework })
    await assert.rejects(readFile(join(project, "docs.config.ts")), { code: "ENOENT" })
    if (framework !== "solid") {
      await writeFile(
        join(project, "docs.config.ts"),
        `
        import { defineConfig } from "@docs-sdk-dev/node/config"
        export default defineConfig({
          site: { url: ${JSON.stringify(canonical)}, persistenceId: ${JSON.stringify(persistenceId)} },
          redirects: [
            { from: "/old-guide/", to: "/guide/introduction/" },
            { from: "/external/", to: "https://example.org/manual/" },
          ],
        })
      `,
      )
      await writeFile(
        join(project, "content/metadata.ts"),
        `
      import { defineMetadata } from "@docs-sdk-dev/core"
      export default defineMetadata({ title: { template: "%s · Packed guide" }, indexing: { exclude: [{ document: "author" }] } })
    `,
      )
      await writeFile(join(project, "content/og.png"), png)
    }
    const extensions = join(project, "content/extensions")
    await mkdir(extensions, { recursive: true })
    await writeFile(
      join(extensions, "notes.extension.ts"),
      'import { notes } from "@docs-dx/notes"\nexport default notes({ title: "Release notes" })\n',
    )
    const guide = join(project, "content/guide")
    await mkdir(join(guide, "@language=fr"), { recursive: true })
    await writeFile(
      join(guide, "@language=fr/localized.md"),
      "---\noutline: full\nderivedFrom: {document: guide/localized, context: {language: en}}\nshowMetadata: [reviewer]\nreviewer: Fixture reviewer\nfingerprint: private-system-field-fixture\n---\n\n# Guide français\n\n## Choisir une section\n\nTexte de vérification.\n\n## Consulter les notes\n\nNotes publiques.\n\n## Reprendre la lecture\n\nSuite du guide.",
    )
    await writeFile(
      join(guide, "localized.md"),
      "# Localized guide\n\n## Choose a section\n\nFixture text.",
    )
    await mkdir(join(project, "content/navigation"), { recursive: true })
    await writeFile(
      join(project, "content/navigation/handbook.navigation.ts"),
      `import { defineNavigation, nav } from "@docs-sdk-dev/core"
      export default defineNavigation([nav.directory("guide", { id: "guide", role: "handbook" })])`,
    )
    await mkdir(join(project, "content/support"), { recursive: true })
    await writeFile(
      join(project, "content/support/faq.md"),
      "# Reference FAQ\n\n## Install the reader\n\nLook up the reader setup process.",
    )
    await writeFile(
      join(project, "content/navigation/products.navigation.ts"),
      `import { defineNavigation, nav } from "@docs-sdk-dev/core"
      export default defineNavigation([
        nav.group("Guide", [
          nav.group("Learn", [
            nav.document("guide/introduction"),
            nav.document("guide/capability"),
            nav.document("guide/localized"),
            nav.document("guide/writing"),
            nav.document("guide/package-counter"),
            nav.document("views/release-notes"),
          ], { id: "learn", role: "section" }),
          nav.group("Author", [nav.document("guide/author")], { id: "author", role: "section" }),
        ], { id: "guide", role: "product" }),
        nav.group("Reference", [
          nav.directory("support", { title: "Help", role: "section" }),
        ], { id: "reference", role: "product" }),
      ])`,
    )
    await mkdir(join(project, "site/labels"), { recursive: true })
    await writeFile(
      join(project, "site/labels/fr.json"),
      JSON.stringify({ documentationNavigation: "Navigation du guide installé" }),
    )
    if (framework === "solid") {
      await writeFile(
        join(guide, "package-counter.mdx"),
        "# Package counter\n\n<ReleaseCounter />\n",
      )
    } else {
      await writeFile(
        join(guide, "package-counter.mdx"),
        `---
openGraph:
  image:
    generate: documentation
    mode: dynamic
---

# Package counter

<ReleaseCounter />
`,
      )
    }
    await writeFile(
      join(extensions, "field-notes.extension.ts"),
      'export { default } from "field-notes-extension"\n',
    )
    await mkdir(join(project, "content/contexts"), { recursive: true })
    await writeFile(
      join(project, "content/contexts/density.context.ts"),
      `
      import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"
      const density = defineContextKey({
        id: "readingDensity", default: "full", values: ["full", "compact"], persistence: "cookie",
      })
      ${
        framework === "react"
          ? `
      const preview = defineContextKey({
        id: "exampleDensity", default: "full", values: ["full", "compact"], scope: "example",
        persistence: "local",
      })
      `
          : ""
      }
      export default defineContext({
        keys: [density${framework === "react" ? ", preview" : ""}],
        grants: {
          Tabs: { read: ["readingDensity"], write: ["readingDensity"] },
          "/guide/author/": { read: ["readingDensity"] },
          ${framework === "react" ? 'ExampleFixture: { read: ["exampleDensity"], write: ["exampleDensity"] },' : ""}
        },
      })
    `,
    )
    const config = join(project, "docs.config.ts")
    const configSource = await readFile(config, "utf8").catch((error) => {
      if (error.code !== "ENOENT") throw error
      return `import { defineConfig } from "@docs-sdk-dev/node/config"
export default defineConfig({ site: { persistenceId: ${JSON.stringify(persistenceId)} } })
`
    })
    await writeFile(
      config,
      'import { fromNavigation } from "@docs-sdk-dev/core"\nimport { defineSource } from "@docs-sdk-dev/core/sources"\n' +
        configSource.replace(
          "defineConfig({",
          `defineConfig({
        urls: { editions: "values", omitDefaults: true },
        dimensions: {
          language: { role: "locale", values: ["en", "fr"], default: "en" },
          handbook: { kind: "preference", values: fromNavigation("handbook", { role: "handbook" }),
            default: "handbook/guide", url: false, persistence: "local" },
          product: { kind: "preference", values: fromNavigation("products", { role: "product" }),
            default: "products/guide", url: false, persistence: "local" },
          guidance: {
            kind: "preference", when: { product: "products/guide" },
            values: ["portable", { id: "native", when: { language: "en" } }],
            default: "portable",
            defaults: [{ value: "native", when: { language: "en" } }],
          },
        },
        sources: [defineSource({ sourceId: "framework-parity", implementationRevision: "1", inputs: [], cache: { version: "1", inputs: "context" }, load: () => ({
          facts: [], assets: [{ path: "resource-assets/framework-parity/report.txt",
            bytes: new TextEncoder().encode("The same published asset for each host.\\n") }],
        }) })],
      `,
        ),
    )
    if (framework === "solid") {
      await writeFile(
        join(project, "site/theme.tsx"),
        `
        import { defineTheme, uiSdkTheme } from "@docs-sdk-dev/solid/theme"
        export default defineTheme({
          extends: uiSdkTheme,
          navigationPreset: "products",
          tokens: { colors: { accent: "#527" } },
          renderers: { "component:field/note": props => <aside data-packed-theme="field">{props.renderDefault()}</aside> },
        })
      `,
      )
    } else {
      await writeFile(
        join(project, "site/theme.mjs"),
        `
        import { createElement } from "react"
        import { defineTheme, uiSdkTheme } from "@docs-sdk-dev/react/theme"
        export default defineTheme({
          extends: uiSdkTheme,
          tokens: { colors: { accent: "#527" } },
          renderers: { "component:field/note": props => createElement("aside", { "data-packed-theme": "field" }, props.renderDefault()) },
        })
      `,
      )
    }
    await writeFile(
      join(guide, "_meta.json"),
      JSON.stringify({ defaults: { outline: "field/evidence" } }),
    )
    await writeFile(
      join(guide, "capability.mdx"),
      `---
outline: full
dimensionDefinitions:
  inputMethod:
    kind: preference
    values: [first, second]
    default: first
---

# Shared capability fixture

## Install the reader

[Download the fixture report](/resource-assets/framework-parity/report.txt).

<FieldNote label="Installed field notes">

This text is rendered by the packed third-party extension.

<Measurement label="Amber survey" />

</FieldNote>

<Tabs context="inputMethod">
<Tab title="First" value="first">Readable before interaction.</Tab>
<Tab title="Second" value="second">

### Stable nested anchor

The second panel remains addressable.

</Tab>
</Tabs>

<Tabs context="readingDensity">
<Tab title="Full version" value="full">Full reading preference.</Tab>
<Tab title="Compact version" value="compact">Compact reading preference.</Tab>
</Tabs>
`,
    )
    await writeFile(
      join(guide, "author.tsx"),
      `
      import type { NativePageProps } from "${framework === "solid" ? "@docs-sdk-dev/solid/native-page" : "@docs-sdk-dev/react/server"}"
      ${
        framework === "solid"
          ? 'import { createEffect, createSignal } from "solid-js"; export const interactive = true'
          : 'import { Document } from "@docs-sdk-dev/react/document"'
      }
      import { content } from "@docs-sdk-dev/core/content"
      export const meta = { title: "Independent native authoring", description: "A packed web host." }
      export const body = content.group([content.heading("Portable body"), content.paragraph("Published without a JSX reader.")])
      export default function Page({ children, document${framework === "solid" ? ", docsContext" : ""} }: NativePageProps) {
        ${
          framework === "solid"
            ? `
          const initial = String(docsContext?.get("readingDensity"))
          const [density, setDensity] = createSignal(initial)
          createEffect(() => docsContext, (context) => {
            Reflect.set(window, "firstContextValue", initial)
            return context?.subscribe("readingDensity", (value) => setDensity(String(value)))
          })
        `
            : ""
        }
        return <section data-packed-native={document.identity.id}>
          ${
            framework === "solid"
              ? '<p>{document.description}</p><output data-packed-density="">{density()}</output>'
              : "<Document.Description document={document} />"
          }
          {children}</section>
      }
    `,
    )
    if (framework === "react")
      await writeFile(
        join(guide, "author-interactive.tsx"),
        `
      import { useState } from "react"
      import { Button } from "@ui-sdk/react/button"
      import { useBoundContext, VariantPlayground } from "@docs-sdk-dev/react/client"
      export const interactive = true
      export const projection = { markdown: "A portable description of the counter." }

      const full = () => <output>Full scoped preview</output>
      const compact = () => <output>Compact scoped preview</output>
      const controls = { source: "author-interactive", export: "default", props: [] }
      const variants = [
        { id: "full-preview", controls, context: { exampleDensity: "full" }, load: async () => full },
        { id: "compact-preview", controls, context: { exampleDensity: "compact" }, load: async () => compact },
      ]
      const placements = [
        { section: "body", example: "first-preview" },
        { section: "body", example: "second-preview" },
      ]
      function ScopedExample({ identity }: { identity: (typeof placements)[number] }) {
        const controller = useBoundContext("ExampleFixture", undefined, identity)
        return <div data-example-placement={identity.example}>
          <Button disabled={!controller} onClick={() => controller?.set("exampleDensity", "compact")}>
            Select compact preview
          </Button>
          <VariantPlayground name="scoped preview" variants={variants} identity={identity} />
        </div>
      }
      export default function Counter() {
        const [count, setCount] = useState(0)
        return <>
          <button type="button" onClick={() => setCount(count + 1)}>Packed counter {count}</button>
          {placements.map((identity) => <ScopedExample key={identity.example} identity={identity} />)}
        </>
      }
    `,
      )
    if (framework === "react")
      await writeFile(
        join(guide, "home.md"),
        "---\nroute: /\n---\n\n# Explicit homepage\n\n[Writing](/guide/writing/).\n",
      )
    if (framework === "next") {
      await writeFile(
        join(guide, "field.mdx"),
        `---
dimensionDefinitions:
  mode: { kind: preference, values: [desk, field, calibration], default: desk }
when: { mode: [field, calibration] }
---

# Field inspection

<ContextContent>
<When mode="calibration">

[Calibrate](/guide/writing/).

</When>
<When>

Record field notes.

</When>
</ContextContent>
`,
      )
      await writeFile(
        join(guide, "ssr.md"),
        "---\ntwitter: null\n---\n\n# Request-time page\n\nDelivered at request time.\n",
      )
      const app = join(project, "app")
      const route = join(app, "guide/ssr")
      await mkdir(route, { recursive: true })
      await writeFile(
        join(route, "page.js"),
        `
        import { headers } from "next/headers"
        import { docs, renderDocsPage } from "../../../lib/docs-page.js"
        const slug = ["guide", "ssr"]
        export const dynamic = "force-dynamic"
        export function generateMetadata() { return docs.getMetadata(slug) }
        export default async function Page({ searchParams }) {
          const query = new URLSearchParams(await searchParams)
          const request = new Request("https://docs.example.test/manual/guide/ssr/?" + query, { headers: await headers() })
          const page = await docs.getPageForRequest(slug, request)
          return <>
            <output data-density={page?.contextSnapshot?.values.readingDensity} />
            {renderDocsPage(page)}
          </>
        }
      `,
      )
      const queryRoute = join(app, "api/published-query")
      await mkdir(queryRoute, { recursive: true })
      await writeFile(
        join(queryRoute, "route.js"),
        `
        import { readFile } from "node:fs/promises"
        import { createHash } from "node:crypto"
        import { encodeSemanticShards } from "@docs-sdk-dev/core"
        import { createDocs, publicPublication } from "@docs-sdk-dev/next/server"
        const file = ".docs-sdk/web-publication.json"
        const open = publicPublication(file)
        let publication
        const docs = createDocs({
          publicPublication() {
            return publication ??= readBase()
          },
        })
        async function readBase() {
          const { search, semantic } = JSON.parse(await readFile(file, "utf8"))
          const shards = encodeSemanticShards(semantic, {
            digest: (text) => createHash("sha256").update(text).digest("hex"),
          })
          const files = new Map(shards.files.map(({ path, text }) => [path, text]))
          files.set("search.json", JSON.stringify(search))
          const base = await open()
          return {
            manifest: { ...base.manifest, search: { path: "search.json" }, semantic: shards.pointer },
            readText: async (path) => files.get(path) ?? base.readText(path),
            readDocument: base.readDocument,
          }
        }
        export async function GET(request) {
          const scope = await docs.forRequest(request)
          const context = { language: "en" }
          const subject = "document:guide/capability"
          const [publicHits, requestHits, publicFact, requestFact] = await Promise.all([
            docs.search("Shared capability fixture", { context }),
            scope.search("Shared capability fixture", { context }),
            docs.resolveFact(subject, context),
            scope.resolveFact(subject, context),
          ])
          return Response.json({
            publicRoutes: publicHits.map(({ route }) => route),
            requestRoutes: requestHits.map(({ route }) => route),
            publicStatus: publicFact.status,
            requestStatus: requestFact.status,
          })
        }
      `,
      )
      const catchAll = join(app, "[...slug]/page.js")
      const source = await readFile(catchAll, "utf8")
      await writeFile(
        catchAll,
        "export const revalidate = 1\n" +
          source.replace(
            "return docs.generateStaticParams({ excludeNative: true })",
            "return docs.generateStaticParams({ excludeNative: true }).then(paths => paths.filter(({ slug }) => slug.join('/') !== 'guide/ssr'))",
          ),
      )
    }
    const dependencies = [
      ...(framework === "solid"
        ? solidSdk
        : sdk.filter((name) => framework === "next" || name !== "next")),
      "create-docs-sdk",
    ]
    installPacked(project, archives, [
      extensionTarball,
      ...dependencies.map((name) => tarballs.get(name)!),
      join(scratch, fixtureExtension!.filename),
      ...(framework === "solid"
        ? ["react@19.3.1", "react-dom@19.3.1"]
        : ["@takumi-rs/core@2.22.1"]),
      // The React fixture authors its own UI SDK component inside a native page.
      ...(framework === "react" ? ["@ui-sdk/react@0.1.0-beta.24"] : []),
    ])
    if (framework === "solid") {
      run(
        process.execPath,
        [
          "--input-type=module",
          "-e",
          `
          import assert from "node:assert/strict"
          import { createRequire } from "node:module"
          const vite = createRequire(import.meta.url)("vite/package.json").version
          for (const host of ["@docs-sdk-dev/site", "@solidjs/vite-plugin"])
            assert.equal(createRequire(import.meta.resolve(host))("vite/package.json").version, vite)
        `,
        ],
        project,
      )
    } else {
      run(process.execPath, ["-e", 'new (require("@takumi-rs/core").Renderer)()'], project)
    }
    const derivations = (args: string[]) =>
      JSON.parse(
        run(
          process.execPath,
          ["node_modules/@docs-sdk-dev/cli/dist/cli.js", "derivations", ...args, "--json"],
          project,
        ),
      ) as { rows: { status: string }[]; sourceReview: string; review: string; status: string }
    const selection = ["--document", "guide/localized"]
    const beforeReview = derivations(selection)
    assert.deepEqual(
      beforeReview.rows.map((row: { status: string }) => row.status),
      ["untracked"],
    )
    const review = derivations(["plan", ...selection, "--source-review", beforeReview.sourceReview])
    assert.ok(review.review)
    assert.equal(derivations(["confirm", review.review]).status, "applied")
    assert.deepEqual(
      derivations(selection).rows.map((row: { status: string }) => row.status),
      ["current"],
    )
    run("npm", ["run", "typecheck"], project)
    const started = performance.now()
    const build = run(
      "npm",
      [
        "run",
        "build",
        ...(framework === "next"
          ? ["--", "--webpack"]
          : framework === "solid"
            ? ["--", "--ssr"]
            : []),
      ],
      project,
    )
    const elapsed = Math.round(performance.now() - started)
    const manifestPath =
      framework === "solid" ? "dist/site/manifest.json" : ".docs-sdk/web-publication.json"
    run(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import assert from "node:assert/strict"
      import { readFile } from "node:fs/promises"
      import { createReader, doc, projectReadingChoices } from "@docs-sdk-dev/reader"
      const output = JSON.parse(await readFile(${JSON.stringify(manifestPath)}, "utf8"))
      const manifest = output.manifest ?? output
      const choices = projectReadingChoices(manifest.dimensionDeclarations)
      assert.deepEqual(choices.handbook.values, ["handbook/guide"])
      assert.deepEqual(choices.product.values, ["products/guide", "products/reference"])
      const french = manifest.documents.find(({ identity }) => identity.id === "localized" && identity.dimensions.language === "fr")
      assert.equal(french.route, "/fr/guide/localized/")
      assert.deepEqual(french.meta, { reviewer: "Fixture reviewer" })
      assert.deepEqual(french.showMetadata, ["reviewer"])
      assert.ok(manifest.navigationViews.some(view => view.name === "handbook" && view.context.language === "fr" && view.nodes[0].children.some(node => node.document === french.key)))
      assert.ok(manifest.navigationViews.some(view => view.name === "field/navigation"))
      const reader = createReader(manifest, () => { throw Error("Outline reads only the manifest.") })
      const inspect = (identity, requested) => reader.context(identity, { edition: identity.dimensions ?? {}, requested })
      assert.equal(inspect(doc("guide/capability")).effective.guidance, "native")
      assert.deepEqual(inspect(french.identity, { guidance: "native" }).available.guidance, ["portable"])
      assert.equal(inspect(french.identity, { guidance: "native" }).effective.guidance, "portable")
      assert.equal(inspect(doc("support/faq"), { guidance: "native" }).effective.guidance, undefined)
      assert.deepEqual(reader.outline(doc("guide/capability"), "field/evidence").map(({ anchor, parent }) => [anchor, parent]), [
        ["measurement", undefined], ["verification", "measurement"]
      ])
    `,
      ],
      project,
    )

    assert.match(build, framework === "solid" ? /"documents": 10\b/ : /"documents": 11\b/)
    const verifyDocument = (html: string) => {
      assert.match(html, /<h1[^>]*>Shared capability fixture<\/h1>/)
      assert.match(html, /id="install-the-reader"/)
      assert.match(html, /id="stable-nested-anchor"/)
      assert.match(html, /<p id="measurement">Amber survey<\/p>/)
      assert.match(html, /href="#verification"/)
      assert.match(html, /This text is rendered by the packed third-party extension/)
      assert.match(html, /data-packed-theme="field"/)
      if (framework !== "solid") assert.match(html, /--docs-color-accent:\s*#527\b/)
      assert.ok(
        html.includes(
          `href="${framework === "solid" ? "" : mounted}/resource-assets/framework-parity/report.txt"`,
        ),
      )
      assert.match(
        html,
        /<a[^>]+href="#installed-field-notes"[^>]*>Field: Installed field notes<\/a>/,
      )
    }
    const localizedPath = "/fr/guide/localized/"
    function verifyLocalized(html: string) {
      assert.match(html, /lang="fr"/)
      assert.match(html, /Guide français/)
      assert.match(html, /Fixture reviewer/)
      assert.doesNotMatch(html, /private-system-field-fixture/)
      assert.match(html, /aria-label="Navigation du guide installé"/)
      assert.ok(
        html.includes("Sommaire fourni par le paquet"),
        "Expected the installed Extension label in the outline",
      )
    }
    let reactScriptBytes = 0
    if (framework === "solid") {
      const home = await readFile(join(project, "dist/site/index.html"), "utf8")
      assert.match(home, /data-landing-previews="none"/)
      assert.match(home, /<h1>Documentation<\/h1>/)
      verifyLocalized(
        await readFile(join(project, "dist/site", localizedPath, "index.html"), "utf8"),
      )
      const native = await readFile(join(project, "dist/site/guide/author/index.html"), "utf8")
      assert.match(native, /data-packed-native="author"/)
      assert.match(native, /id="portable-body"/)
      assert.match(native, /Published without a JSX reader/)
      verifyDocument(await readFile(join(project, "dist/site/guide/capability/index.html"), "utf8"))
      assert.match(native.replace(/<!--[\s\S]*?-->/g, ""), /<output[^>]*>full<\/output>/)
      if (browser) {
        await withSolidOutput(project, (origin) => exerciseBrowser(origin, "/guide/capability/"))
        await withHost(
          project,
          [
            "--input-type=module",
            "-e",
            `
          import { serveSite } from "@docs-sdk-dev/site/server"
          const server = await serveSite(process.cwd(), { host: "127.0.0.1", port: 0 })
          console.log(server.url)
        `,
          ],
          async (origin) => {
            verifyLocalized(await (await fetch(origin + localizedPath)).text())
            const { expect } = await import("@playwright/test")
            const context = await browser.newContext()
            try {
              const cookie = preferenceCookie()
              const equal = cookie.indexOf("=")
              await context.addCookies([
                {
                  url: origin,
                  name: cookie.slice(0, equal),
                  value: cookie.slice(equal + 1),
                },
              ])
              const page = await context.newPage()
              const errors: string[] = []
              page.on("pageerror", (error) => errors.push(error.message))
              const response = await page.goto(origin + "/guide/author/")
              assert.equal(response?.headers()["cache-control"], "private, no-store")
              await expect(page.locator("[data-packed-density]")).toHaveText("compact")
              await expect
                .poll(() =>
                  page.evaluate(() => Reflect.get(window, "firstContextValue") as unknown),
                )
                .toBe("compact")
              assert.deepEqual(errors, [])
            } finally {
              await context.close()
            }
          },
        )
      }
    } else if (framework === "next") {
      assert.match(build, /● \/guide\/introduction/)
      assert.match(
        await readFile(join(project, ".next/server/app/guide/release-notes.html"), "utf8"),
        /Includes the extension.s published release summary/,
      )
      const packaged = await readFile(
        join(project, ".next/server/app/guide/package-counter.html"),
        "utf8",
      )
      assert.match(packaged, /Portable release counter/)
      assert.match(packaged, /data-docs-island/)
      const native = await readFile(join(project, ".next/server/app/guide/author.html"), "utf8")
      assert.match(native, /data-packed-native="author"/)
      assert.match(native, /id="portable-body"/)
      assert.match(native, /Published without a JSX reader/)
      assert.match(native, /<title>Independent native authoring · Packed guide<\/title>/)
      verifyDocument(
        await readFile(join(project, ".next/server/app/guide/capability.html"), "utf8"),
      )
      assert.match(build, /ƒ \/api\/search/)
      const home = await readFile(join(project, ".next/server/app/index.html"), "utf8")
      assert.match(home, /<title>Introduction · Packed guide<\/title>/)
      assert.match(home, /<h1>Introduction<\/h1>/)
      const { redirects } = JSON.parse(
        await readFile(join(project, ".next/routes-manifest.json"), "utf8"),
      ) as { redirects: { source: string; destination: string; statusCode: number }[] }
      const redirect = redirects.find((entry) => entry.source === mounted + "/old-guide")
      assert.equal(redirect?.statusCode, 308)
      assert.equal(redirect?.destination, mounted + "/guide/introduction/")
      await withHost(
        project,
        ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", "0"],
        async (origin) => {
          for (const endpoint of ["markdown", "agent"]) {
            const url = origin + mounted + "/api/" + endpoint + "/guide/field"
            assert.equal((await fetch(url)).status, 404)
            for (const mode of ["field", "calibration"]) {
              const response = await fetch(url + "?ctx.mode=" + mode + "&section=body")
              assert.equal(response.status, 200)
              const text =
                endpoint === "agent"
                  ? ((await response.json()) as { markdown: string }).markdown
                  : await response.text()
              if (mode === "calibration")
                assert.ok(text.includes(`[Calibrate](${mounted}/guide/writing/)`), text)
              else assert.match(text, /Record field notes/)
            }
          }
          await exerciseBrowser(origin, "/guide/capability/", mounted)
          await exerciseProductNavigation(origin, mounted)
          verifyLocalized(await (await fetch(origin + mounted + localizedPath)).text())
          await verifyMetadata(origin)
          await verifyGeneratedImage(origin, project)
          const queries = await fetch(origin + mounted + "/api/published-query", {
            headers: crawler,
          })
          assert.equal(queries.status, 200)
          const { publicRoutes, requestRoutes, publicStatus, requestStatus } =
            (await queries.json()) as {
              publicRoutes: string[]
              requestRoutes: string[]
              publicStatus: string
              requestStatus: string
            }
          assert.ok(
            publicRoutes.some((route: string) =>
              route.split("#", 1)[0]?.endsWith("/guide/capability/"),
            ),
          )
          assert.deepEqual(publicRoutes, requestRoutes)
          assert.equal(publicStatus, "exact")
          assert.equal(requestStatus, "exact")
          const ssr = await fetch(origin + mounted + "/guide/ssr/", {
            headers: { ...crawler, cookie: preferenceCookie() },
            redirect: "manual",
          })
          assert.equal(ssr.status, 200)
          assert.match(ssr.headers.get("cache-control") ?? "", /no-store/)
          const personalized = await ssr.text()
          assert.match(personalized, /data-density="compact"/)
          const independent = await Promise.all([
            fetch(origin + mounted + "/guide/ssr/", { headers: crawler }),
            fetch(origin + mounted + "/guide/ssr/?ctx.readingDensity=full", {
              headers: { ...crawler, cookie: preferenceCookie() },
            }),
          ])
          for (const response of independent)
            assert.match(await response.text(), /data-density="full"/)
          const head = personalized.split("</head>")[0]!
          assert.match(head, /<title>Request-time page · Packed guide<\/title>/)
          assert.doesNotMatch(head, /noindex/)
          assert.match(head, /property="og:title" content="Request-time page"/)
          assert.doesNotMatch(head, /name="twitter:/)
          const isr = await fetch(origin + mounted + "/guide/introduction/", {
            headers: { ...crawler, cookie: preferenceCookie() },
          })
          assert.equal(isr.status, 200)
          assert.match(isr.headers.get("cache-control") ?? "", /s-maxage=1(?:,|$)/)
          assert.match(
            (await isr.text()).split("</head>")[0]!,
            /<title>Introduction · Packed guide<\/title>/,
          )
        },
      )
    } else {
      await withHost(project, ["server.mjs"], async (origin) => {
        const base = origin + mounted
        assert.match(await (await fetch(base + "/")).text(), /<h1[^>]*>Explicit homepage<\/h1>/)
        const home = await fetch(base + "/", { headers: { accept: "text/markdown" } })
        const homeText = await home.text()
        assert.ok(homeText.includes(`[Writing](${mounted}/guide/writing/)`), homeText)
        const agent = await fetch(base + "/_docs/agent/")
        assert.equal(((await agent.json()) as { markdown: string }).markdown, homeText)
        for (const [route, destination] of [
          ["/external/", "https://example.org/manual/"],
          ["/old-guide/", mounted + "/guide/introduction/"],
        ]) {
          const response = await fetch(base + route, { redirect: "manual" })
          assert.equal(response.status, 308)
          assert.equal(response.headers.get("location"), destination)
        }
        verifyLocalized(await (await fetch(origin + mounted + localizedPath)).text())
        await verifyGeneratedImage(origin, project)
        const generated = await fetch(origin + mounted + "/guide/release-notes/")
        assert.equal(generated.status, 200)
        assert.match(await generated.text(), /Includes the extension.s published release summary/)
        const packaged = await fetch(origin + mounted + "/guide/package-counter/")
        assert.equal(packaged.status, 200)
        assert.match(await packaged.text(), /data-docs-island/)
        const native = await verifyMetadata(origin)
        assert.match(native, /data-packed-native="author"/)
        assert.match(native, /id="portable-body"/)
        assert.match(native, /Published without a JSX reader/)
        assert.doesNotMatch(native, /docs-page-data|\/_docs\/client\.js/)
        const assetUrl = origin + mounted + "/resource-assets/framework-parity/report.txt"
        const report = await fetch(assetUrl)
        assert.equal(report.status, 200)
        assert.equal(await report.text(), "The same published asset for each host.\n")
        assert.equal(
          (await fetch(assetUrl, { method: "HEAD" })).headers.get("etag"),
          report.headers.get("etag"),
        )
        const etag = report.headers.get("etag")
        assert.ok(etag)
        assert.equal((await fetch(assetUrl, { headers: { "if-none-match": etag } })).status, 304)
        const personal = await fetch(origin + mounted + "/guide/capability/", {
          headers: { cookie: preferenceCookie() },
        })
        assert.equal(personal.headers.get("cache-control"), "private, no-store")
        assert.equal(personal.headers.get("vary"), "Accept, Cookie")
        assert.match(await personal.text(), /"values":\{[^}]*"readingDensity":"compact"/)
        const markdown = await fetch(origin + mounted + "/guide/capability/", {
          headers: { accept: "text/markdown" },
        })
        assert.equal(markdown.status, 200)
        assert.equal(markdown.headers.get("content-type"), "text/markdown; charset=utf-8")
        assert.equal(markdown.headers.get("vary"), "Accept, Cookie")
        assert.equal(markdown.headers.get("cache-control"), "private, no-store")
        assert.match(await markdown.text(), /^# /m)
        const personalMarkdown = await fetch(origin + mounted + "/guide/capability/", {
          headers: { accept: "text/markdown", cookie: preferenceCookie() },
        })
        assert.equal(personalMarkdown.status, 200)
        assert.equal(personalMarkdown.headers.get("vary"), "Accept, Cookie")
        assert.equal(personalMarkdown.headers.get("cache-control"), "private, no-store")
        assert.match(await personalMarkdown.text(), /^# /m)
        const publicReport = await fetch(assetUrl, { headers: { cookie: preferenceCookie() } })
        assert.equal(publicReport.headers.get("cache-control"), report.headers.get("cache-control"))
        assert.equal(publicReport.headers.get("vary"), report.headers.get("vary"))
        const markup = await (await fetch(origin + mounted + "/guide/capability/")).text()
        assert.match(markup, /"values":\{[^}]*"readingDensity":"full"/)
        verifyDocument(markup)
        const sources = [...markup.matchAll(/<script[^>]+src="(\/[^"?]+\.js)"/g)].map(
          (match) => match[1]!,
        )
        for (const path of new Set(sources)) {
          const asset = await fetch(origin + path)
          assert.equal(asset.status, 200)
          reactScriptBytes += gzipSync(Buffer.from(await asset.arrayBuffer())).length
        }
        const interactive = await (
          await fetch(origin + mounted + "/guide/author-interactive/")
        ).text()
        assert.match(interactive, /Packed counter /)
        const routeChunk = interactive.match(
          /"nativeChunk":"(\/manual\/_docs\/native\/view-\d+\.js)"/,
        )?.[1]
        assert.ok(routeChunk)
        assert.doesNotMatch(interactive, /content\/guide\/author-interactive\.tsx/)
        assert.equal((await fetch(origin + routeChunk)).status, 200)
        assert.equal((await fetch(origin + routeChunk.replace(/\.js$/, ".mjs"))).status, 404)
        await exerciseBrowser(origin, "/guide/capability/", mounted)
        await exerciseProductNavigation(origin, mounted)
        if (browser) {
          const { expect } = await import("@playwright/test")
          const context = await browser.newContext()
          try {
            const page = await context.newPage()
            const errors: string[] = []
            page.on("pageerror", (error) => errors.push(error.message))
            await page.goto(origin + mounted + "/guide/author-interactive/")
            const first = page.locator('[data-example-placement="first-preview"]')
            const second = page.locator('[data-example-placement="second-preview"]')
            await first.getByRole("button", { name: "Select compact preview" }).click()
            await page.reload()
            for (const preview of [first, second])
              await preview.getByRole("button", { name: "Run scoped preview" }).click()
            await expect(first.getByText("Compact scoped preview")).toBeVisible()
            await expect(second.getByText("Full scoped preview")).toBeVisible()
            assert.deepEqual(errors, [])
          } finally {
            await context.close()
          }
        }
      })
    }
    const staticHtml =
      framework === "solid"
        ? await readFile(join(project, "dist/site/guide/capability/index.html"), "utf8")
        : framework === "next"
          ? await readFile(join(project, ".next/server/app/guide/capability.html"), "utf8")
          : undefined
    const scripts = new Set(
      [...(staticHtml?.matchAll(/<script[^>]+src="(\/[^"?]+\.js)"/g) ?? [])].map(
        (match) => match[1]!,
      ),
    )
    let startupBytes = reactScriptBytes
    for (const path of scripts) {
      const base = framework === "solid" ? "dist/site" : ".next"
      startupBytes += gzipSync(
        await readFile(
          join(
            project,
            base,
            decodeURIComponent(
              (framework === "next" ? path.slice(mounted.length) : path).replace(
                /^\/(?:_next\/)?/,
                "",
              ),
            ),
          ),
        ),
      ).length
    }
    const budget = initialScriptBudgets[framework]
    assert.ok(
      startupBytes > 0 && startupBytes <= budget,
      `${framework} initial JavaScript is ${startupBytes} gzip bytes. Budget ${budget}.`,
    )
    await verifyInstalledAccess(project, framework)
    console.log(
      JSON.stringify({ framework, buildMs: elapsed, initialScriptGzipBytes: startupBytes }),
    )
  }
} finally {
  await browser?.close()
  await rm(scratch, { recursive: true, force: true })
}
