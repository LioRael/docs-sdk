import { explainProject } from "../packages/cli/src/workflow.js"
import { generateProjectDeclarations } from "../packages/node/src/project-symbols.js"
import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test, { type TestContext } from "node:test"
import {
  createManifest,
  planAccessView,
  publicAccessView,
  requestAccessView,
  type Document,
  type EntityInput,
} from "@docs-sdk-dev/core"
import { semanticOutline } from "@docs-sdk-dev/reader"
import { content, projectContent } from "@docs-sdk-dev/core/content"
import { createAccessSession, defineAccess } from "@docs-sdk-dev/core/access"
import { createWebPublicationView } from "@docs-sdk-dev/node/internal/web-serving"
import { servePublicationMcp } from "../packages/node/src/publication-mcp.ts"
import { compileWebPublication } from "../packages/node/src/web-publication.ts"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { buildSite } from "../packages/site/src/build.ts"
import { serveSite } from "../packages/site/src/site-server.ts"
import { publishDocumentation } from "../packages/cli/src/dependency.ts"

test("named policies infer the host context and fail closed", async () => {
  let contexts = 0
  const access = defineAccess({
    context: (request) => {
      contexts++
      return { token: request.headers.get("authorization") }
    },
    policies: {
      member: ({ token }) => token === "valid",
      paid: async ({ token }) => token === "valid",
      unavailable: async () => {
        throw new Error("Session lookup failed")
      },
    },
  })
  const rule = access.rule({ all: ["member"], any: ["paid"] })
  if (false) {
    // @ts-expect-error only registered policy names are accepted
    access.rule("unknown")
  }
  const resource = { kind: "site" } as const
  const session = createAccessSession(
    access,
    new Request("https://docs.example", { headers: { authorization: "valid" } }),
  )
  assert.equal(await session.allows([], resource), true)
  assert.equal(contexts, 0)
  assert.equal(await session.allows([rule], resource), true)
  assert.equal(await session.allows(["paid", "member"], resource), true)
  assert.equal(await session.allows(["missing"], resource), false)
  assert.equal(await session.allows([{ any: ["unavailable", "paid"] }], resource), false)
  assert.equal(contexts, 1)
})

test("an authorized graph preserves registered relations and hides their denied dependencies", async () => {
  const access = defineAccess({
    context: (request) => request.headers.has("authorization"),
    policies: { member: (value) => value },
  })
  const entities: EntityInput[] = [
    {
      id: "symbol:inputs",
      type: "symbol",
      data: { name: "input fact" },
      provenance: [],
      access: ["member"],
    },
    {
      id: "symbol:generated",
      type: "symbol",
      data: { name: "derived fact" },
      provenance: [],
      relations: [{ type: "catalog/uses", target: "symbol:inputs" }],
    },
  ]
  const plan = planAccessView([], {
    access,
    entities,
    relationTypes: [
      {
        name: "catalog/uses",
        from: "symbol",
        to: "symbol",
        impact: "dependants",
        context: "compatible",
      },
    ],
  })!
  const publicView = createWebPublicationView(publicAccessView(plan, []), "fixture")
  assert.deepEqual(publicView.semantic.entities, [])
  const request = new Request("https://docs.example", { headers: { authorization: "fixture" } })
  const authorized = createWebPublicationView(
    await requestAccessView(plan, [], access, request),
    "fixture",
  )
  assert.deepEqual(
    authorized.semantic.entities.map((entity) => entity.id),
    ["symbol:generated", "symbol:inputs"],
  )
  assert.deepEqual(
    authorized.semantic.relations.map((relation) => relation.type),
    ["catalog/uses"],
  )
})

test("HTTP MCP resolves only the projections each request needs", async () => {
  const document: Document = {
    identity: { scope: "guide", id: "start", dimensions: {} },
    key: '["guide","start",[]]',
    route: "/guide/start/",
    title: "Start",
    mode: "markdown",
    provenance: [],
    omitted: [],
    sections: [
      {
        id: "body",
        title: "Body",
        artifacts: [{ html: "<p>Example</p>", markdown: "Example", provenance: [] }],
      },
    ],
  }
  const source = createWebPublicationView(
    {
      documents: [document],
      siteAllowed: true,
      allowsAsset: () => true,
      redirects: [],
      entities: [],
      relations: [],
    },
    "fixture",
  )
  const accessed: string[] = []
  const publication = new Proxy(source, {
    get(target, property, receiver) {
      if (typeof property === "string") accessed.push(property)
      return Reflect.get(target, property, receiver) as unknown
    },
  })
  async function call(method: string, params: object = {}) {
    accessed.length = 0
    const response = await servePublicationMcp(
      new Request("https://docs.example/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
      publication,
    )
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    return (await response.json()) as {
      result: {
        resources: { uri: string }[]
        contents: { text: string; mimeType: string }[]
      }
    }
  }

  for (const method of ["initialize", "ping", "tools/list"]) {
    assert.ok((await call(method)).result)
    assert.deepEqual(accessed, ["manifest"])
  }
  const uri = "docs://site/" + source.manifest.documents[0]!.markdown
  assert.match((await call("resources/read", { uri })).result.contents[0].text, /Example/)
  assert.ok(accessed.includes("documents"))
  assert.ok(!accessed.includes("search"))
  assert.ok(!accessed.includes("semantic"))

  const listing = await call("resources/list")
  const semantic = listing.result.resources.find(({ uri }: { uri: string }) =>
    uri.startsWith("docs://semantic/"),
  )
  assert.ok(semantic)
  assert.ok(accessed.includes("semantic"))
  assert.ok(!accessed.includes("documents"))
  assert.ok(!accessed.includes("search"))
  const read = await call("resources/read", { uri: semantic.uri })
  assert.equal(read.result.contents[0].mimeType, "application/json")
  assert.ok(!accessed.includes("documents"))
  assert.ok(!accessed.includes("search"))
})

test("HTTP MCP lists document-only pages without opening the semantic index", async () => {
  const document: Document = {
    identity: { scope: "guide", id: "start", dimensions: {} },
    key: '["guide","start",[]]',
    route: "/guide/start/",
    title: "Start",
    mode: "markdown",
    provenance: [],
    omitted: [],
    sections: [],
  }
  const documents = Array.from({ length: 101 }, (_, index) => ({
    ...document,
    identity: { ...document.identity, id: "page-" + index },
    key: JSON.stringify(["guide", "page-" + index, []]),
    route: "/guide/page-" + index + "/",
  }))
  const publication = createWebPublicationView(
    {
      documents,
      siteAllowed: true,
      allowsAsset: () => true,
      redirects: [],
      entities: [],
      relations: [],
    },
    "fixture",
  )
  let graphOpens = 0
  const authorized = new Proxy(publication, {
    get(target, property, receiver) {
      if (property === "semantic") graphOpens++
      return Reflect.get(target, property, receiver) as unknown
    },
  })
  async function list(cursor?: string) {
    const response = await servePublicationMcp(
      new Request("https://docs.example/mcp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "resources/list",
          params: { cursor },
        }),
      }),
      authorized,
    )
    assert.equal(response.status, 200)
    return (await response.json()) as {
      result: { resources: { uri: string }[]; nextCursor?: string }
    }
  }
  const first = (await list()).result
  assert.equal(first.resources.length, 100)
  assert.ok(first.nextCursor)
  assert.equal(graphOpens, 0)
  const second = (await list(first.nextCursor)).result
  assert.match(second.resources[0]!.uri, /^docs:\/\/site\//)
  assert.match(second.resources[1]!.uri, /^docs:\/\/semantic\//)
  assert.equal(graphOpens, 1)
})

test("HTTP MCP attaches an excerpt from the Context that matched the search", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/mcp-excerpts-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = join(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    `
export default { dimensions: { framework: { kind: "preference", values: ["solid", "react"], default: "solid" } } }
`,
  )
  await writeFile(
    join(pages, "setup.mdx"),
    `# Configure

<ContextContent>
<When framework="react">

React configuringtoken instructions.

</When>
<When>

Solid default instructions.

</When>
</ContextContent>
`,
  )
  const publication = await compileWebPublication(root)
  const response = await servePublicationMcp(
    new Request("https://docs.example/mcp", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: {
          name: "docs_context",
          arguments: { query: "configuringtoken", context: { framework: "react" } },
        },
      }),
    }),
    publication,
  )
  const body = (await response.json()) as {
    result: { structuredContent: { results: { markdown?: string }[] } }
  }
  const excerpt = body.result.structuredContent.results[0]?.markdown
  assert.ok(excerpt)
  assert.match(excerpt, /React configuringtoken instructions/)
  assert.doesNotMatch(excerpt, /Solid default/)
})

test("compiled Web hosts defer Markdown paths and preserve Context-specific document and section reads", async () => {
  const identity = { scope: "guide", id: "setup", dimensions: {} }
  const sections = (markdown: string) => [
    {
      id: "body",
      title: "Setup",
      artifacts: [{ markdown, html: "<p>Setup</p>", provenance: [] }],
    },
  ]
  const base: Document = {
    identity,
    key: '["guide","setup",[]]',
    title: "Setup",
    route: "/guide/setup/",
    mode: "markdown",
    provenance: [],
    omitted: [],
    sections: sections("Default setup"),
  }
  const variant = { ...base, sections: sections("React setup") }
  const document = {
    ...base,
    contextVariants: [{ context: { framework: "react" }, document: variant }],
  }
  const manifest = createManifest([document], "fixture")
  const record = manifest.documents[0]!
  let sectionReads = 0
  manifest.documents[0] = new Proxy(record, {
    get(target, property, receiver) {
      if (property === "sections") sectionReads++
      return Reflect.get(target, property, receiver) as unknown
    },
  })
  const web = createCompiledPublication({ manifest, documents: [document] })
  assert.equal(web.reader.lookup(identity)?.title, "Setup")
  assert.equal(web.readDocument({ key: base.key }), document)
  assert.equal(sectionReads, 0)

  const projection = record.contextVariants![0]!
  assert.equal(web.readDocument({ key: base.key, markdown: projection.markdown }), variant)
  assert.match(await web.readText(projection.markdown), /React setup/)
  assert.match(await web.readText(projection.sections[0]!.markdown), /React setup/)
  assert.match(await web.readText(record.sections[0]!.markdown), /Default setup/)
  assert.equal(sectionReads, 1)
})

test("outline links stay readable without disclosing a protected parent anchor or reference", async () => {
  const access = defineAccess({
    context: (request) => request.headers.has("authorization"),
    policies: { member: (value) => value },
  })
  const identity = { scope: "guide", id: "outline", dimensions: {} }
  const document: Document = {
    identity,
    key: JSON.stringify([identity.scope, identity.id, []]),
    route: "/guide/outline/",
    title: "Outline",
    sections: [
      {
        id: "restricted-zone",
        title: "Restricted zone",
        access: ["member"],
        artifacts: [{ html: "<p>Hidden</p>", markdown: "Hidden", provenance: [] }],
      },
      {
        id: "public",
        artifacts: [
          {
            ...projectContent({
              schemaVersion: 1,
              blocks: [
                {
                  ...content.paragraph("Visible notes"),
                  outline: {
                    kind: "note",
                    text: "Visible notes",
                    level: 3,
                    anchor: "notes",
                    parent: "restricted-zone",
                    reference: "symbol:private",
                  },
                },
              ],
            }),
            provenance: [],
          },
        ],
      },
    ],
    mode: "template",
    provenance: [],
    omitted: [],
  }
  const entities: EntityInput[] = [
    {
      id: "symbol:private",
      type: "symbol",
      data: { name: "private" },
      provenance: [],
      access: ["member"],
    },
  ]
  const plan = planAccessView([document], { access, entities })!
  const visible = publicAccessView(plan, [document]).documents
  assert.deepEqual(semanticOutline(visible[0]!), [
    { anchor: "notes", kind: "note", text: "Visible notes", level: 3, section: "public" },
  ])
  assert.doesNotMatch(
    JSON.stringify(
      createWebPublicationView(publicAccessView(plan, [document]), "fixture").manifest,
    ),
    /restricted-zone|symbol:private/,
  )
  const request = new Request("https://docs.example", { headers: { authorization: "fixture" } })
  const authorized = await requestAccessView(plan, [document], access, request)
  const note = semanticOutline(authorized.documents[0]!).find((entry) => entry.anchor === "notes")
  assert.equal(note?.parent, "restricted-zone")
  assert.equal(note?.reference, "symbol:private")
})

test("the native Site splits public artifacts and reevaluates host sessions at every private surface", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/access-site-test-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp("examples/access-site", root, {
    recursive: true,
    filter: (path) =>
      !["/dist", "/.docs-sdk", "/node_modules"].some((segment) => path.endsWith(segment)),
  })
  const config = join(root, "docs.config.ts")
  const options =
    'import { fromNavigation } from "@docs-sdk-dev/core"\n' +
    (await readFile(config, "utf8")).replace(
      "  access,",
      `  access,
      dimensions: { product: {
        kind: "preference", values: fromNavigation("products", { role: "product" }),
        default: "products/plan", persistence: "local",
      } },`,
    )
  await writeFile(config, options)
  const navigation = join(root, "content/navigation")
  await mkdir(navigation, { recursive: true })
  await writeFile(
    join(navigation, "products.navigation.ts"),
    `import { defineNavigation, nav } from "@docs-sdk-dev/core"
    export default defineNavigation([
      nav.group("Plan a visit", [nav.document("guide/welcome")], { id: "plan", role: "product" }),
      nav.group("Premium materials", [nav.document("guide/pro")], { id: "hidden-product-731", role: "product" }),
    ])`,
  )
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({ type: "module", name: "access-site-acceptance", version: "1.0.0" }),
  )
  await assert.rejects(buildSite(root), { code: "DOCS_ACCESS_DELIVERY" })
  const projectDeclarations = await generateProjectDeclarations(root)
  assert.match(projectDeclarations, /products\/plan/)
  assert.doesNotMatch(projectDeclarations, /hidden-product-731/)
  const explanation = await explainProject(root, { target: "dimension:product" })
  assert.match(JSON.stringify(explanation), /products\/plan/)
  assert.doesNotMatch(JSON.stringify(explanation), /hidden-product-731/)
  await assert.rejects(
    publishDocumentation({
      root,
      output: join(root, "dist/docs"),
      exports: {
        handbook: { scope: "guide", id: "handbook" },
      },
    }),
    { code: "DOCS_ACCESS_DELIVERY" },
  )
  const publishedModule = await publishDocumentation({
    root,
    output: join(root, "dist/docs"),
    exports: {
      welcome: { scope: "guide", id: "welcome" },
    },
  })
  assert.match(
    await readFile(join(publishedModule.directory, "content/guide/welcome/index.md"), "utf8"),
    /plan a visit/,
  )

  const secret = process.env.DOCS_DEMO_PASSWORD
  process.env.DOCS_DEMO_PASSWORD = "test-session-key"
  t.after(() => {
    if (secret === undefined) delete process.env.DOCS_DEMO_PASSWORD
    else process.env.DOCS_DEMO_PASSWORD = secret
  })
  await writeFile(
    join(root, "content/pages/guide/composed.mdx"),
    '# Linked private guide\n\n<Include ref="guide/handbook" />\n',
  )
  await writeFile(
    join(root, "content/pages/guide/native-public.tsx"),
    `
    export const meta = { title: "Public native" }
    export const interactive = true
    export const projection = { markdown: "Public portable projection." }
    export default function Page() { return <h1>Public native view.</h1> }
  `,
  )
  await writeFile(
    join(root, "content/pages/guide/native-private.tsx"),
    `
    export const meta = { title: "Private native", access: "pro" }
    export const interactive = true
    export const projection = { markdown: "authorized-native-portable-731" }
    export default function Page() { return <h1>hidden-only-native-source-731</h1> }
  `,
  )
  const build = await buildSite(root, { ssr: true })
  const publicPath = join(root, "dist/site")
  const forbidden =
    /silverwhistle|moonspanner|Staff Notes|compassforge|greenfennel|purpleheath|eldermap|\/guide\/pro\/|authorized-native-portable-731|hidden-only-native-source-731|hidden-product-731|\/guide\/native-private\//
  for (const file of await readdir(publicPath, { recursive: true, withFileTypes: true }))
    if (file.isFile())
      assert.doesNotMatch(
        await readFile(join(file.parentPath, file.name), "utf8"),
        forbidden,
        file.name,
      )

  const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
  t.after(server.close)
  const get = (path: string, cookie?: string, options: RequestInit = {}) =>
    fetch(new URL(path, server.url), {
      ...options,
      redirect: "manual",
      headers: { ...(cookie && { cookie }), ...options.headers },
    })
  const login = async (account: string) => {
    const response = await get("/session", undefined, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer test-session-key",
      },
      body: JSON.stringify({ account }),
    })
    assert.equal(response.status, 204)
    return response.headers.get("set-cookie")!.split(";")[0]!
  }
  const noStore = (response: Response) => {
    assert.match(response.headers.get("cache-control") ?? "", /private, no-store/)
    assert.match(response.headers.get("vary") ?? "", /Authorization, Cookie/i)
  }
  const anonymous = await get("/guide/welcome/")
  assert.equal(anonymous.status, 200)
  const publicHtml = await anonymous.text()
  assert.match(publicHtml, /plan a visit/)
  assert.doesNotMatch(publicHtml, /revalidateProtectedHistory/)
  const themeStyle = /href="(\/assets\/docs-[a-f0-9]{12}\.css)"/.exec(publicHtml)?.[1]
  assert.ok(themeStyle)
  const stylesheet = await get(themeStyle, undefined, { headers: { "accept-encoding": "br" } })
  assert.equal(stylesheet.status, 200)
  assert.equal(stylesheet.headers.get("content-encoding"), "br")
  assert.equal(stylesheet.headers.get("cache-control"), "public, max-age=31536000, immutable")
  const etag = stylesheet.headers.get("etag")
  assert.ok(etag)
  await stylesheet.arrayBuffer()
  const unchanged = await get(themeStyle, undefined, {
    headers: { "accept-encoding": "br", "if-none-match": etag },
  })
  assert.equal(unchanged.status, 304)
  assert.match(unchanged.headers.get("vary") ?? "", /Accept-Encoding/i)
  const publicNative = await get("/guide/native-public/")
  assert.equal(publicNative.status, 200)
  const publicNativeHtml = await publicNative.text()
  assert.match(publicNativeHtml, /Public native view\./)
  assert.match(publicNativeHtml, /data-docs-native-module=/)
  for (const path of [
    "/guide/pro/",
    "/guide/pro/index.html",
    "/content/guide/pro/index.md",
    "/content/guide/pro/sections/body.md",
    "/protected-assets/calibration.txt",
    "/api/docs/markdown?route=/guide/pro/",
    "/api/docs/agent?route=/guide/pro/",
    "/guide/native-private/",
  ]) {
    const denied = await get(path)
    assert.equal(denied.status, 404, path)
    noStore(denied)
    assert.doesNotMatch(await denied.text(), forbidden)
  }
  const member = await login("member")
  const pro = await login("pro")
  const staff = await login("internal")
  const orchid = await login("orchid")
  const protectedNative = await get("/guide/native-private/", pro)
  assert.equal(protectedNative.status, 200)
  noStore(protectedNative)
  const protectedNativeHtml = await protectedNative.text()
  assert.match(protectedNativeHtml, /authorized-native-portable-731/)
  assert.doesNotMatch(
    protectedNativeHtml,
    /data-docs-native-module=|data-docs-native-client|hidden-only-native-source-731/,
  )
  for (const [path, allowed, denied, marker] of [
    ["/guide/member/", member, undefined, "eldermap"],
    ["/guide/pro/", pro, member, "moonspanner"],
    ["/internal/notes/", staff, pro, "compassforge"],
    ["/guide/fern/", member, orchid, "greenfennel"],
    ["/guide/orchid/", orchid, member, "purpleheath"],
    ["/protected-assets/calibration.txt", pro, member, "silverwhistle"],
    ["/api/docs/agent?route=/guide/pro/", pro, member, "moonspanner"],
    ["/api/docs/markdown?route=/guide/pro/", pro, member, "moonspanner"],
  ] as const) {
    const result = await get(path, allowed, {
      headers: { "accept-encoding": "br", "if-none-match": "*" },
    })
    assert.equal(result.status, 200, path)
    noStore(result)
    assert.equal(result.headers.get("content-encoding"), null)
    assert.equal(result.headers.get("etag"), null)
    assert.match(await result.text(), new RegExp(marker))
    const miss = await get(path, denied)
    assert.equal(miss.status, 404, path)
    noStore(miss)
  }
  assert.doesNotMatch(await (await get("/guide/handbook/", member)).text(), forbidden)
  const protectedHtml = await (await get("/guide/handbook/", pro)).text()
  assert.match(protectedHtml, /silverwhistle/)
  assert.match(protectedHtml, /hidden-product-731/)
  assert.match(protectedHtml, /revalidateProtectedHistory/)
  assert.doesNotMatch(await (await get("/guide/composed/", member)).text(), forbidden)
  assert.match(await (await get("/guide/composed/", pro)).text(), /silverwhistle/)
  assert.deepEqual(
    (await (await get("/api/docs/search?q=silverwhistle", member)).json()).results,
    [],
  )
  assert.match(await (await get("/api/docs/search?q=silverwhistle", pro)).text(), /silverwhistle/)
  assert.doesNotMatch(
    await (await get("/api/docs/semantic?id=document:internal/notes", pro)).text(),
    /Staff Notes/,
  )
  assert.match(
    await (await get("/api/docs/semantic?id=document:internal/notes", staff)).text(),
    /Staff Notes/,
  )

  const mcp = (cookie?: string) =>
    get("/api/docs/mcp", cookie, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "resources/list" }),
    })
  assert.doesNotMatch(
    await (await mcp(member)).text(),
    /Equipment Ledger|Orchid Survey|Staff Notes/,
  )
  assert.match(await (await mcp(pro)).text(), /Equipment Ledger/)
  const deniedPrefetch = await get("/guide/pro/", member, {
    headers: { purpose: "prefetch", "if-none-match": "*" },
  })
  assert.equal(deniedPrefetch.status, 404)
  noStore(deniedPrefetch)
  const authorizedPrefetch = await get("/guide/handbook/", pro, {
    headers: { "sec-purpose": "prefetch;prerender" },
  })
  assert.equal(authorizedPrefetch.status, 200)
  noStore(authorizedPrefetch)
  assert.doesNotMatch(await authorizedPrefetch.text(), /silverwhistle/)
  const revoked = await get("/session", pro, { method: "DELETE" })
  assert.equal(revoked.status, 204)
  assert.equal((await get("/guide/pro/", pro)).status, 404)
  assert.deepEqual((await (await get("/api/docs/search?q=moonspanner", pro)).json()).results, [])
  assert.doesNotMatch(await (await mcp(pro)).text(), /Equipment Ledger/)

  await writeFile(config, options.replace('environment.DOCS_DEMO_PRIVATE === "1"', "true"))
  const whole = await buildSite(root, { ssr: true })
  assert.notEqual(whole.buildRevision, build.buildRevision)
  const privateServer = await serveSite(root, { host: "127.0.0.1", port: 0 })
  t.after(privateServer.close)
  const anonymousWhole = await fetch(privateServer.url, { redirect: "manual" })
  assert.equal(anonymousWhole.status, 302)
  noStore(anonymousWhole)
  assert.match(anonymousWhole.headers.get("location") ?? "", /^\/session(?:\?|$)/)
  const privateApi = await fetch(new URL("/api/docs/search?q=station", privateServer.url))
  assert.equal(privateApi.status, 401)
  noStore(privateApi)
})

for (const renderer of ["solid", "react"] as const) {
  test(`the ${renderer} Site uses the same authorized reading in HTML, outline, Markdown and Agent`, (t) =>
    assertAuthorizedReading(t, renderer))
}

async function assertAuthorizedReading(t: TestContext, renderer: "solid" | "react") {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk", "access-reading-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/guide"), { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    `
    import { defineConfig } from "@docs-sdk-dev/site/config"
    import { defineAccess } from "@docs-sdk-dev/core/access"
    export default defineConfig({
      site: { renderer: "${renderer}" },
      access: defineAccess({
        context: (request) => request.headers.get("authorization") === "Bearer valid",
        policies: { member: (member) => member },
      }),
      dimensions: {
        location: { kind: "preference", values: ["desk", "field"], default: "desk" },
      },
    })
    `,
  )
  await writeFile(
    join(root, "content/guide/inspection.mdx"),
    `# Inspection

<ContextContent>
<When location="field">

## Outdoor inspection

Record the indicator.

:::restricted{access="member"}
## Member calibration

reading-secret-calibration-729
:::

</When>
<When>

## Desk inspection

Read the last recorded result.

</When>
</ContextContent>
`,
  )
  await buildSite(root, { ssr: true })
  const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
  t.after(server.close)
  const get = (path: string, field: boolean, member: boolean) => {
    const url = new URL(path, server.url)
    if (field) url.searchParams.set("ctx.location", "field")
    return fetch(url, { headers: member ? { authorization: "Bearer valid" } : undefined })
  }
  const route = "/guide/inspection/"
  const secret = /reading-secret-calibration-729/
  for (const [member, field] of [
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ] as const) {
    const responses = await Promise.all(
      [route, "/api/docs/markdown?route=" + route, "/api/docs/agent?route=" + route].map((path) =>
        get(path, field, member),
      ),
    )
    const [html, markdown, agent] = await Promise.all(
      responses.map(async (response) => {
        assert.equal(response.status, 200, response.url)
        return response.text()
      }),
    )
    for (const body of [html!, markdown!, agent!]) {
      assert.match(body, field ? /Outdoor inspection/ : /Desk inspection/)
      if (member && field) assert.match(body, secret)
      else assert.doesNotMatch(body, secret)
    }
    if (member && field) assert.match(html!, /href="#member-calibration"/)
    else assert.doesNotMatch(html!, /href="#member-calibration"/)
    const alternate = /<link rel="alternate" type="text\/markdown" href="([^"]+)"/.exec(html!)?.[1]
    assert.ok(alternate)
    const direct = await get(alternate, false, member)
    assert.equal(direct.status, 200)
    assert.equal(await direct.text(), markdown)
  }

  const files = await readdir(join(root, "dist/site"), { recursive: true, withFileTypes: true })
  for (const file of files) {
    if (file.isFile())
      assert.doesNotMatch(
        await readFile(join(file.parentPath, file.name), "utf8"),
        secret,
        file.name,
      )
  }
}
