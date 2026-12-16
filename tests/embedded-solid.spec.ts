import {
  expectReferenceAgent,
  expectReferenceDirectory,
  benchIdentity,
  copyReferencePublication,
  expectConditionalDocumentContent,
  copyReferenceAccess,
  privateReferenceText,
  expectReferenceFieldProjection,
  expectReferenceMarkdown,
  expectReferencePublication,
  expectReferenceSearch,
  expectToolReleases,
  toolReleases,
  fieldContext,
  nativeReferenceRoute,
  referenceIdentity,
  referenceRoute,
  workshopIdentity,
  workshopRoute,
} from "./fixtures/reference-publication.js"
import { expect, test } from "@playwright/test"
import { createServer } from "vite"
import { createHash } from "node:crypto"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { openPinnedReader } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"
import { renderNativePage } from "../examples/react/src/native-page.ts"
import { openWebPublicationView } from "@docs-sdk-dev/node/publication"
import { buildPublication } from "@docs-sdk-dev/next/build"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
import { access } from "../examples/next/lib/access.ts"

test("a Solid app owns the help route and reads the selected publication without the Site shell", async ({
  page,
}) => {
  const server = await createServer({
    root: resolve("examples/embedded-solid"),
    server: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  })
  try {
    await server.listen()
    const { renderHelp } = await server.ssrLoadModule("/src/server.tsx")
    const readText = (path: string) => readFile(resolve("apps/playground/dist/site", path), "utf8")
    const rendered = (await renderHelp(JSON.parse(await readText("manifest.json")), readText, {
      scope: "guide",
      id: "getting-started",
    })) as string
    expect(rendered).toContain("Start locally")
    expect(rendered).toContain("Product help")
    await page.goto(server.resolvedUrls!.local[0]!)
    const help = page.getByRole("complementary", { name: "Product help" })
    await expect(help.locator("pre")).toContainText("Start locally")
    await page
      .getByRole("navigation", { name: "Help topics" })
      .getByRole("link", { name: "Authoring", exact: true })
      .click()
    await expect(help.getByRole("heading")).toHaveText("Authoring")
    await expect(help.locator("pre")).toContainText("Keep section IDs stable")
    await expect(
      help.getByRole("navigation", { name: "Related sections" }).getByRole("link").first(),
    ).toBeVisible()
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
  } finally {
    await server.close()
  }
})

test("an HTTP host mounts private Solid help and authorizes each request before reading its publication", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/private-solid-help-"))
  const vite = await createServer({
    root: resolve("examples/embedded-solid"),
    server: { middlewareMode: true },
    logLevel: "error",
  })
  let server: ReturnType<typeof createFetchServer> | undefined
  try {
    const reads: string[] = []
    async function build(audience: string) {
      const folder = resolve(root, audience)
      const pages = resolve(folder, "content/pages/help")
      await mkdir(pages, { recursive: true })
      await writeFile(
        resolve(pages, "dispatch.md"),
        `# Dispatch help\n\nThe ${audience} dispatch manual.\n`,
      )
      await writeFile(
        resolve(pages, "details.md"),
        `# Dispatch details\n\nDetails for the ${audience} desk.\n`,
      )
      await copyReferencePublication(folder, { publicWorkflow: true, renderer: "solid" })
      const { inventoryRevision } = await buildSite(folder)
      const publication = await openPinnedReader(inventoryRevision, {
        readBytes(path) {
          reads.push(audience)
          return readFile(resolve(folder, "dist/site", path))
        },
        sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
      })
      const navigation = publication.reader.navigation({ ...workshopIdentity, dimensions: {} })
      const procedures = navigation?.view.nodes[0]?.children?.find(
        ({ title }) => title === "Workshop procedures",
      )
      expect(procedures?.children?.[0]?.route).toBe(workshopRoute + "bench/")
      const runtime = createDocsRuntime({ reader: publication })
      try {
        const reference = runtime.resolvePage({ identity: referenceIdentity, match: "exact" })
        expect(reference.status).toBe("exact")
        if (reference.status !== "exact") throw new Error("Missing Reference document")
        expect(reference.document.route).toBe(referenceRoute)
        expectReferenceMarkdown((await reference.read())!.markdown)
        const native = runtime.resolvePage({ identity: "guide/field-console", match: "exact" })
        expect(native.status).toBe("exact")
        if (native.status !== "exact") throw new Error("Missing native page projection")
        expect(native.document.route).toBe(nativeReferenceRoute)
        expect((await native.read())?.markdown).toContain(
          "The field console records one inspection per station.",
        )
        const selected = runtime.resolvePage({
          identity: "guide/workflow",
          context: fieldContext,
          match: "exact",
        })
        expect(selected.status).toBe("exact")
        if (selected.status !== "exact") throw new Error("Missing field projection")
        expectReferenceFieldProjection((await selected.read())!.markdown)
        const alpine = runtime.resolvePage({
          identity: "guide/reference-inputs/regions/europe/alpine",
          context: fieldContext,
          match: "exact",
        })
        expect(alpine.status).toBe("exact")
        if (alpine.status !== "exact") throw new Error("Missing Alpine calibration projection")
        expect((await alpine.read())?.markdown).toContain("Anemometer calibration")
        expect(
          runtime.resolvePage({
            identity: "guide/reference-inputs/regions/europe/field-check",
            match: "exact",
          }).status,
        ).toBe("unsupported-context")
        const check = runtime.resolvePage({
          identity: "guide/reference-inputs/regions/europe/field-check",
          context: fieldContext,
          match: "exact",
        })
        expect(check.status).toBe("exact")
        if (check.status !== "exact") throw new Error("Missing field inspection projection")
        expectConditionalDocumentContent((await check.read())!.markdown)
        expectReferenceSearch(await runtime.search("anemometer", { limit: 20 }))
      } finally {
        runtime.dispose()
      }
      return publication
    }
    const north = await build("north"),
      south = await build("south")
    const sessions = new Map([
      ["Bearer north", north],
      ["session=south", south],
    ])
    const { createPrivateHelpHandler } = (await vite.ssrLoadModule(
      "/src/server.tsx",
    )) as typeof import("../examples/embedded-solid/src/server.tsx")
    server = createFetchServer(
      "https://product.example",
      createPrivateHelpHandler({
        identity(pathname) {
          if (pathname === referenceRoute) return referenceIdentity
          if (pathname === workshopRoute) return workshopIdentity
          if (pathname === workshopRoute + "bench/") return benchIdentity
          const release = toolReleases.find(({ route }) => route === pathname)
          if (release) return release.identity
          const id = /^\/workspace\/help\/([a-z]+)$/.exec(pathname)?.[1]
          return id ? { scope: "help", id } : undefined
        },
        href(route) {
          if (route.startsWith(workshopRoute)) return route
          const id = /^\/help\/([a-z]+)\//.exec(route)?.[1]
          return id ? "/workspace/help/" + id : undefined
        },
        authorize: async (req) =>
          sessions.get(req.headers.get("Authorization") ?? req.headers.get("Cookie") ?? "") ?? null,
        fallback: async (req) =>
          new URL(req.url).pathname === "/workspace"
            ? new Response("Workspace home")
            : new Response(null, { status: 404 }),
      }),
    )
    await new Promise<void>((done) => server!.listen(0, "127.0.0.1", done))
    const address = server.address()
    if (!address || typeof address === "string") throw new Error("Expected an HTTP listener")
    const host = "http://127.0.0.1:" + address.port
    const path = host + "/workspace/help/dispatch"
    reads.length = 0
    expect((await request.get(path)).status()).toBe(403)
    expect(await (await request.get(host + "/workspace")).text()).toBe("Workspace home")
    expect((await request.get(host + "/manifest.json")).status()).toBe(404)
    expect(
      (
        await request.get(host + "/workspace/help/missing", {
          headers: { Authorization: "Bearer north" },
        })
      ).status(),
    ).toBe(404)
    expect(reads).toEqual([])
    for (const [headers, own, other] of [
      [{ Authorization: "Bearer north" }, "north", "south"],
      [{ Cookie: "session=south" }, "south", "north"],
    ] as const) {
      const response = await request.get(path, { headers })
      expect(response.status()).toBe(200)
      expect(response.headers()["cache-control"]).toBe("private, no-store")
      expect(response.headers().vary).toBe("Authorization, Cookie, Accept")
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
    const agentHeaders = { Accept: "application/json" }
    const agentUrl = host + referenceRoute
    expect((await request.get(agentUrl, { headers: agentHeaders })).status()).toBe(403)
    await expectReferenceAgent(
      await request.get(agentUrl, {
        headers: { ...agentHeaders, Authorization: "Bearer north" },
      }),
    )
    await page.setExtraHTTPHeaders({ Authorization: "Bearer north" })
    await expectReferencePublication(page, host + referenceRoute, { portableMarkdown: true })
    await expectReferenceDirectory(page, host, { portableMarkdown: true })
    await expectToolReleases(page, host)
    await page.goto(path)
    await expect(page.getByRole("heading", { name: "Dispatch help" })).toBeVisible()
    await page
      .getByRole("navigation", { name: "Related sections" })
      .getByRole("link", { name: "Dispatch details" })
      .click()
    await expect(page).toHaveURL(host + "/workspace/help/details")
    await expect(page.locator("article pre")).toContainText("Details for the north desk.")
    sessions.set("Bearer north", south)
    expect(
      await (await request.get(path, { headers: { Authorization: "Bearer north" } })).text(),
    ).toContain("The south dispatch manual.")
    sessions.delete("Bearer north")
    reads.length = 0
    expect((await request.get(path, { headers: { Authorization: "Bearer north" } })).status()).toBe(
      403,
    )
    expect(reads).toEqual([])
  } finally {
    const listening = server
    if (listening) await new Promise<void>((done) => listening.close(() => done()))
    await vite.close()
    await rm(root, { recursive: true, force: true })
  }
})

test("embedded Solid and plain React reuse a request-authorized Reader and the host session", async () => {
  test.setTimeout(90_000)
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/embedded-access-"))
  const host = await createServer({
    root: resolve("examples/embedded-solid"),
    server: { middlewareMode: true },
    logLevel: "error",
  })
  const sessionStore = resolve(root, ".docs-sdk/sessions.json")
  const previousStore = process.env.DOCS_FIXTURE_SESSIONS_FILE
  try {
    await mkdir(resolve(root, "lib"))
    await cp("examples/next/lib/access.ts", resolve(root, "lib/access.ts"))
    await writeFile(
      resolve(root, "docs.config.ts"),
      'import { access } from "./lib/access.ts"; export default { access };',
    )
    await mkdir(resolve(root, "content/pages/private/north"), { recursive: true })
    const page = resolve(root, "content/pages/private/north/handbook.md")
    await writeFile(
      page,
      "---\naccess: { all: [member, organization] }\n---\n\n# North handbook\n\nGlacier readiness briefing.\n",
    )
    await copyReferenceAccess(root)
    const build = await buildPublication(root, undefined, {
      privateOutput: ".docs-sdk/handbook.private.json",
    })
    const file = resolve(root, ".docs-sdk/handbook.private.json")
    process.env.DOCS_FIXTURE_SESSIONS_FILE = sessionStore
    await writeFile(
      sessionStore,
      JSON.stringify({ help: { organization: "north", tier: "member" } }),
    )
    async function authorize(request: Request) {
      return createCompiledPublication(
        await openWebPublicationView(file, access, request, build.buildRevision),
      )
    }
    const { createPrivateHelpHandler } = (await host.ssrLoadModule(
      "/src/server.tsx",
    )) as typeof import("../examples/embedded-solid/src/server.tsx")
    const identity = { scope: "private/north", id: "handbook" }
    const route = (token?: string) =>
      new Request("https://workspace.example/help", {
        headers: token ? { cookie: "docs-session=" + token } : {},
      })
    const serve = createPrivateHelpHandler({
      identity: () => identity,
      authorize,
      href: () => "/help",
      fallback: async () => new Response(null, { status: 404 }),
    })
    const response = await serve(route("help"))
    expect(response.headers.get("cache-control")).toBe("private, no-store")
    expect(await response.text()).toContain("Glacier readiness briefing")
    const publication = await authorize(route("help"))
    const react = createDocsRuntime({ reader: publication })
    expect(
      renderNativePage(
        publication.readDocument(
          publication.manifest.documents.find(({ identity }) => identity.id === "handbook")!,
        ),
        publication.manifest,
      ),
    ).toContain("Glacier readiness briefing")
    const calibration = { scope: "private/members", id: "calibration" }
    const help = createPrivateHelpHandler({
      identity: () => calibration,
      authorize,
      href: () => "/help",
      fallback: async () => new Response(null, { status: 404 }),
    })
    const denied = await help(route())
    expect(denied.status).toBe(404)
    const allowed = await help(route("help"))
    expect(allowed.headers.get("cache-control")).toBe("private, no-store")
    expect(await allowed.text()).toContain(privateReferenceText)
    const authorizedPage = react.resolvePage({ identity: calibration, match: "exact" })
    expect(authorizedPage.status).toBe("exact")
    if (authorizedPage.status === "exact") {
      expect((await authorizedPage.read())?.markdown).toContain(privateReferenceText)
    }
    expect(await react.search("Glacier")).toHaveLength(1)
    expect((await react.facts.resolve("document:private/north/handbook")).status).toBe("exact")
    expect((await serve(route())).status).toBe(404)
    await writeFile(sessionStore, "{}")
    expect((await serve(route("help"))).status).toBe(404)
    const revoked = createDocsRuntime({ reader: await authorize(route("help")) })
    expect(await revoked.search("Glacier")).toEqual([])
    expect((await revoked.facts.resolve("document:private/north/handbook")).status).toBe(
      "not-found",
    )
  } finally {
    if (previousStore === undefined) delete process.env.DOCS_FIXTURE_SESSIONS_FILE
    else process.env.DOCS_FIXTURE_SESSIONS_FILE = previousStore
    await host.close()
    await rm(root, { recursive: true, force: true })
  }
})
