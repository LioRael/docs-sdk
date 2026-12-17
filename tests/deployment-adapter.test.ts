import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { createServer, type RequestListener } from "node:http"
import { createHash } from "node:crypto"
import { cp, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { promisify } from "node:util"
import { gunzipSync } from "node:zlib"
import { pathToFileURL } from "node:url"
import test from "node:test"
import { serveSite } from "@docs-sdk-dev/site/server"
import { openPinnedReader } from "@docs-sdk-dev/reader"
import { createApiQuota } from "../packages/node/src/agent-delivery.js"
import { createPortalHandler } from "../examples/react/src/delivery.js"

type Deployment = {
  inventoryRevision: string
  buildRevision: string
  directory: string
  publicDirectory: string
}

const run = promisify(execFile)
const cli = resolve("packages/cli/dist/cli.js")

test("API quota follows the structured-field draft and resets independently after its window", () => {
  let now = 100
  const consume = createApiQuota({ requests: 2, seconds: 60 }, () => now)
  assert.deepEqual(consume("a"), {
    allowed: true,
    headers: {
      "Cache-Control": "private, no-store",
      "RateLimit-Policy": "docs-api;q=2;w=60",
      RateLimit: "docs-api;a=1;w=60",
    },
  })
  assert.equal(consume("a").allowed, true)
  now = 59999
  assert.equal(consume("a").headers["Retry-After"], "1")
  assert.equal(consume("b").allowed, true)
  now = 60000
  assert.equal(consume("a").headers.RateLimit, "docs-api;a=1;w=60")
})

test("local deployment adapters pin one publication and keep secured assets on Node", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/deployment-targets-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp("examples/access-site", root, {
    recursive: true,
    filter: (path) =>
      !["dist", ".docs-sdk", "node_modules"].some((name) => path.endsWith("/" + name)),
  })
  await writeFile(
    join(root, "content/pages/guide/setup.mdx"),
    `# Setup

<ContextContent>
<When framework="react" packageManager="pnpm">

Install React with pnpm.

</When>
<When framework="react">

Install React with npm.

</When>
<When>

Install Solid.

</When>
</ContextContent>
`,
  )
  await mkdir(join(root, "public"), { recursive: true })
  await writeFile(
    join(root, "public/agent-profile.json"),
    JSON.stringify({ vercelApiQuota: { requests: 2, seconds: 3600 } }),
  )
  const config = join(root, "docs.config.ts")
  await writeFile(
    config,
    (await readFile(config, "utf8"))
      .replace(
        "  site: {",
        `  dimensions: {
        framework: {kind: "preference", values: ["solid", "react"], default: "solid"},
        packageManager: {kind: "preference", values: ["npm", "pnpm"], default: "npm"}
      },
      site: {`,
      )
      .replace("  access,", '  access,\n  redirects: [{ from: "/old/", to: "/guide/welcome/" }],')
      .replace(
        'title: "Field Station Handbook",',
        'title: "Field Station Handbook", url: "https://example.test/docs/", agent: true,',
      ),
  )
  async function docs(...args: string[]) {
    const { stdout } = await run(process.execPath, [cli, ...args, "--root", root, "--json"])
    return JSON.parse(stdout) as Deployment
  }

  await docs("build", "--ssr")
  const [staticSite, node, vercel, cloudflare] = await Promise.all([
    docs("deploy", "static"),
    docs("deploy", "node"),
    docs("deploy", "vercel", "--hybrid"),
    docs("deploy", "cloudflare", "--hybrid"),
  ])
  for (const candidate of [staticSite, node, vercel, cloudflare]) {
    assert.equal(candidate.inventoryRevision, staticSite.inventoryRevision)
    assert.ok((await lstat(candidate.publicDirectory)).isDirectory())
    await assert.rejects(
      lstat(join(candidate.publicDirectory, "protected-assets/calibration.txt")),
      { code: "ENOENT" },
    )
    for (const entry of await readdir(candidate.publicDirectory, {
      recursive: true,
      withFileTypes: true,
    })) {
      if (entry.isFile())
        assert.doesNotMatch(
          await readFile(join(entry.parentPath, entry.name), "utf8"),
          /silverwhistle|moonspanner|compassforge/,
        )
    }
  }
  assert.deepEqual(await docs("deploy", "verify", "vercel", "--hybrid"), vercel)
  assert.deepEqual(await docs("deploy", "node", "--revision", node.buildRevision), node)
  const site = await serveSite(node.directory, { port: 0, host: "127.0.0.1" })
  t.after(site.close)
  const requestUrl = "docs/guide/welcome/"
  const markdownHeaders = { accept: "text/markdown" }
  const markdown = await fetch(site.url + requestUrl, { headers: markdownHeaders })
  assert.equal(markdown.status, 200)
  assert.match(await markdown.text(), /plan a visit/)
  assert.equal((await fetch(site.url + "docs/protected-assets/calibration.txt")).status, 404)

  const priorPassword = process.env.DOCS_DEMO_PASSWORD
  process.env.DOCS_DEMO_PASSWORD = "local-deployment-fixture"
  t.after(() => {
    if (priorPassword === undefined) delete process.env.DOCS_DEMO_PASSWORD
    else process.env.DOCS_DEMO_PASSWORD = priorPassword
  })
  const login = await fetch(site.url + "docs/session", {
    method: "POST",
    headers: {
      authorization: "Bearer local-deployment-fixture",
      "content-type": "application/json",
    },
    body: JSON.stringify({ account: "pro" }),
  })
  assert.equal(login.status, 204)
  const cookie = login.headers.get("set-cookie")!.split(";")[0]!
  const secured = await fetch(site.url + "docs/protected-assets/calibration.txt", {
    headers: { cookie },
  })
  assert.equal(secured.status, 200)
  assert.equal(secured.headers.get("cache-control"), "private, no-store")

  const publicList = await fetch(site.url + "docs/api/v1/docs", { headers: { cookie } })
  assert.equal(publicList.status, 200)
  const catalog = await publicList.text()
  assert.match(catalog, /"route":"\/docs\/guide\/welcome\/"/)
  assert.doesNotMatch(catalog, /internal\/notes|silverwhistle/)
  const { documents } = JSON.parse(catalog) as {
    documents: { route: string; markdownPath: string }[]
  }
  const welcome = documents.find((item) => item.route === "/" + requestUrl)
  assert.ok(welcome)
  assert.equal(welcome.markdownPath, "/docs/content/guide/welcome/index.md")
  const raw = await fetch(new URL(welcome.markdownPath, site.url))
  assert.equal(raw.status, 200)
  const apiPage = await fetch(site.url + "docs/api/v1/docs/page?path=/" + requestUrl)
  const detail = (await apiPage.json()) as { document: unknown; markdown: string }
  assert.deepEqual(detail.document, welcome)
  assert.equal(detail.markdown, await raw.text())
  const privatePage = await fetch(
    site.url + "docs/api/v1/docs/page?path=%2Fdocs%2Finternal%2Fnotes%2F",
    { headers: { cookie } },
  )
  assert.equal(privatePage.status, 404)
  assert.equal(privatePage.headers.get("content-type"), "application/problem+json")
  const canonical = '<https://example.test/docs/guide/welcome/>; rel="canonical"'
  const aliasPath = "docs/guide/welcome.md"
  const nodeAlias = await fetch(site.url + aliasPath)
  assert.equal(nodeAlias.headers.get("link"), canonical)
  assert.match(await nodeAlias.text(), /plan a visit/)
  assert.equal(markdown.headers.get("link"), null)
  assert.equal(markdown.headers.get("x-robots-tag"), null)
  assert.match(
    await readFile(join(staticSite.publicDirectory, "llms.txt"), "utf8"),
    /\/docs\/guide\/llms.txt/,
  )

  // A second product can serve request-rendered help with only the verified public publication.
  const publication = await openPinnedReader(staticSite.inventoryRevision, {
    readBytes: (path) => readFile(join(staticSite.publicDirectory, path)),
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
  })
  const helpPortal = createPortalHandler(publication, {
    renderOnRequest: (scope) => scope === "guide",
    serveAsset: async () => new Response(null, { status: 404 }),
  })
  const embeddedHelp = await helpPortal(new Request("https://example.test/" + requestUrl))
  assert.equal(embeddedHelp.status, 200)
  assert.match(await embeddedHelp.text(), /plan a visit/)
  assert.equal(publication.buildRevision, staticSite.buildRevision)
  assert.equal(
    (await helpPortal(new Request("https://example.test/docs/internal/notes/"))).status,
    404,
  )

  const configFile = join(vercel.directory, ".vercel/output/config.json")
  const routes = JSON.parse(await readFile(configFile, "utf8")).routes as {
    src?: string
    status?: number
    headers?: Record<string, string>
    has?: unknown
  }[]
  assert.ok(
    routes.some(
      (route) => route.status === 301 && route.headers?.location === "/docs/guide/welcome/",
    ),
  )
  assert.ok(routes.some((route) => route.has && new RegExp(route.src!).test("/" + requestUrl)))
  const fnFile = join(
    vercel.directory,
    ".vercel/output/functions/__docs_sdk_markdown.func/index.mjs",
  )
  const { default: handler } = (await import(pathToFileURL(fnFile).href)) as {
    default: RequestListener
  }
  const fn = createServer(handler)
  await new Promise<void>((done) => fn.listen(0, "127.0.0.1", done))
  t.after(() => new Promise<void>((done) => fn.close(() => done())))
  const address = fn.address()
  assert.ok(address && typeof address === "object")
  const fnUrl =
    "http://127.0.0.1:" + address.port + "/__docs_sdk_markdown?__docs_route=/" + requestUrl
  const result = await fetch(fnUrl, { headers: markdownHeaders })
  assert.equal(result.headers.get("content-type"), "text/markdown; charset=utf-8")
  assert.equal(result.headers.get("vary"), "Accept")
  assert.equal(result.headers.get("cache-control"), "no-store")
  assert.equal(result.headers.get("content-location"), "/docs/content/guide/welcome/index.md")
  assert.match(await result.text(), /plan a visit/)
  const head = await fetch(fnUrl, { method: "HEAD", headers: markdownHeaders })
  assert.equal(head.status, 200)
  assert.equal(await head.text(), "")
  // The broad platform Accept rule can enter the function even when HTML actually wins.
  const htmlHeaders = { accept: "text/markdown;q=0.3, text/html" }
  const html = await fetch(fnUrl, { headers: htmlHeaders })
  assert.equal(html.status, 200)
  assert.equal(html.headers.get("content-type"), "text/html; charset=utf-8")
  assert.equal(html.headers.get("content-encoding"), null)
  assert.equal(html.headers.get("vary"), "Accept")
  assert.equal(html.headers.get("cache-control"), "no-cache")
  assert.equal(html.headers.get("content-location"), null)
  const staticHtml = await readFile(join(vercel.publicDirectory, "guide/welcome/index.html"))
  assert.match(
    staticHtml.toString(),
    /rel="canonical" href="https:\/\/example.test\/docs\/guide\/welcome\//,
  )
  assert.deepEqual(Buffer.from(await html.arrayBuffer()), staticHtml)
  const headHtml = await fetch(fnUrl, { method: "HEAD", headers: htmlHeaders })
  assert.equal(headHtml.status, html.status)
  assert.equal(headHtml.headers.get("content-type"), html.headers.get("content-type"))
  assert.equal(headHtml.headers.get("cache-control"), html.headers.get("cache-control"))
  assert.equal(await headHtml.text(), "")
  const functionHtml = join(dirname(fnFile), "public/docs/guide/welcome/index.html")
  await assert.rejects(lstat(functionHtml), { code: "ENOENT" })
  const fallback = await readFile(functionHtml + ".gz")
  assert.ok(fallback.length < staticHtml.length)
  assert.equal(fallback.readUInt32LE(4), 0, "gzip header must not embed a build timestamp")
  assert.deepEqual(gunzipSync(fallback), staticHtml)

  const functionBase = "http://127.0.0.1:" + address.port + "/__docs_sdk_markdown"
  const vercelCatalog = await fetch(functionBase + "?__docs_agent=/docs/api/v1/docs")
  assert.equal(await vercelCatalog.text(), catalog)
  assert.equal(vercelCatalog.headers.get("ratelimit"), null)
  const oldVercel = process.env.VERCEL
  process.env.VERCEL = "1"
  try {
    const headers = { "x-vercel-forwarded-for": "192.0.2.10" }
    const target = functionBase + "?__docs_agent=/docs/api/v1/docs"
    const limited = await fetch(target, { headers })
    assert.equal(limited.status, 200)
    assert.equal(limited.headers.get("ratelimit-policy"), "docs-api;q=2;w=3600")
    assert.match(limited.headers.get("ratelimit") ?? "", /^docs-api;a=1;w=\d+$/)
    assert.equal(limited.headers.get("cache-control"), "private, no-store")
    assert.equal(await limited.text(), catalog)
    const limitedHead = await fetch(target, { method: "HEAD", headers })
    assert.equal(limitedHead.status, 200)
    assert.equal(await limitedHead.text(), "")
    const exhausted = await fetch(target, { headers })
    assert.equal(exhausted.status, 429)
    assert.match(exhausted.headers.get("retry-after") ?? "", /^[1-9]\d*$/)
    assert.equal(exhausted.headers.get("content-type"), "application/problem+json")
    assert.equal((await exhausted.json()).code, "rate_limit_exceeded")
    assert.equal(
      (await fetch(target, { headers: { "x-vercel-forwarded-for": "192.0.2.11" } })).status,
      200,
    )
    const openApi = JSON.parse(
      await readFile(join(vercel.publicDirectory, "openapi.json"), "utf8"),
    ) as {
      paths: Record<
        string,
        Record<string, { responses: Record<string, { headers: Record<string, unknown> }> }>
      >
    }
    assert.ok(openApi.paths["/api/v1/docs"].get.responses["429"].headers["Retry-After"])
  } finally {
    if (oldVercel === undefined) delete process.env.VERCEL
    else process.env.VERCEL = oldVercel
  }
  const vercelAlias = await fetch(functionBase + "?__docs_agent=/" + aliasPath, { method: "HEAD" })
  assert.equal(vercelAlias.status, 200)
  assert.equal(vercelAlias.headers.get("link"), canonical)
  assert.equal(await vercelAlias.text(), "")
  const vercelMissing = await fetch(functionBase + "?__docs_missing=/docs/absent", {
    headers: markdownHeaders,
  })
  assert.equal(vercelMissing.status, 404)
  assert.match(await vercelMissing.text(), /\/docs\/llms.txt/)
  const vercelMissingHtml = await fetch(functionBase + "?__docs_missing=/docs/absent", {
    headers: htmlHeaders,
  })
  assert.equal(vercelMissingHtml.status, 404)
  assert.equal(vercelMissingHtml.headers.get("content-type"), "text/html; charset=utf-8")
  assert.deepEqual(
    Buffer.from(await vercelMissingHtml.arrayBuffer()),
    await readFile(join(vercel.publicDirectory, "404.html")),
  )

  const { default: worker } = (await import(
    pathToFileURL(join(cloudflare.directory, "worker.mjs")).href
  )) as { default: { fetch(request: Request, env: unknown): unknown } }
  const env = {
    ASSETS: {
      async fetch(request: Request) {
        const path = decodeURIComponent(new URL(request.url).pathname)
        const file = path.endsWith("/") ? path.slice(1) + "index.html" : path.slice(1)
        const bytes = await readFile(join(cloudflare.directory, "public", file)).catch(() => null)
        return bytes
          ? new Response(request.method === "HEAD" ? null : bytes, {
              headers: {
                "content-type": path.endsWith("/") ? "text/html" : "application/octet-stream",
              },
            })
          : new Response(null, { status: 404 })
      },
    },
  }
  const workerRequest = (path: string, init?: RequestInit) =>
    worker.fetch(new Request("https://example.test/" + path, init), env) as Promise<Response>
  // Follow the same shared link through Node and both generated adapters, including Vercel's rewrite.
  for (const [query, expected] of [
    ["", "Install Solid."],
    ["ctx.framework=react", "Install React with npm."],
    ["ctx.framework=react&pm=pnpm", "Install React with pnpm."],
    ["ctx.framework=unknown", null],
  ] as const) {
    const route = "docs/guide/setup/"
    const init = { headers: markdownHeaders }
    const [nodeResult, vercelResult, workerResult] = await Promise.all([
      fetch(site.url + route + "?" + query, init),
      fetch(functionBase + "?__docs_route=/" + route + "&" + query, init),
      workerRequest(route + "?" + query, init),
    ])
    const content = await nodeResult.text()
    assert.equal(nodeResult.status, expected ? 200 : 404)
    const location = nodeResult.headers.get("content-location")
    if (expected) {
      assert.ok(content.includes(expected), content)
      assert.ok(location)
      assert.equal(await (await fetch(new URL(location, site.url))).text(), content)
    } else assert.equal(location, null)
    for (const response of [vercelResult, workerResult]) {
      assert.equal(response.status, nodeResult.status)
      assert.equal(response.headers.get("content-location"), location)
      assert.equal(response.headers.get("vary"), "Accept")
      assert.equal(await response.text(), content)
    }
  }
  const workerMarkdown = await workerRequest(requestUrl, { headers: markdownHeaders })
  assert.equal(
    workerMarkdown.headers.get("content-location"),
    result.headers.get("content-location"),
  )
  assert.match(await workerMarkdown.text(), /plan a visit/)
  assert.equal(await (await workerRequest("docs/api/v1/docs")).text(), catalog)
  const workerAlias = await workerRequest("docs/guide/welcome.md")
  assert.equal(workerAlias.headers.get("content-type"), "text/markdown; charset=utf-8")
  assert.equal(workerAlias.headers.get("link"), canonical)
  assert.equal(workerMarkdown.headers.get("link"), null)
  assert.match(await workerAlias.text(), /plan a visit/)
  const workerMissing = await workerRequest("docs/absent", { headers: markdownHeaders })
  assert.equal(workerMissing.status, 404)
  assert.match(await workerMissing.text(), /\/docs\/llms.txt/)
  const workerHtml = await workerRequest(requestUrl)
  assert.equal(workerHtml.headers.get("vary"), "Accept")
  assert.equal(workerHtml.headers.get("content-type"), "text/html")
  assert.equal(
    (await workerRequest("docs/protected-assets/calibration.txt", { headers: markdownHeaders }))
      .status,
    404,
  )
  assert.match(
    await readFile(join(cloudflare.directory, "public/_redirects"), "utf8"),
    /\/docs\/old\/ \/docs\/guide\/welcome\/ 301/,
  )

  await writeFile(functionHtml + ".gz", "corrupt HTML fallback")
  await assert.rejects(docs("deploy", "verify", "vercel", "--hybrid"), /Deployment files differ/)
  // Markdown only touches Markdown assets, even if an HTML fallback is unreadable.
  const unaffectedMarkdown = await fetch(fnUrl, { headers: markdownHeaders })
  assert.equal(unaffectedMarkdown.status, 200)
  assert.match(await unaffectedMarkdown.text(), /plan a visit/)
  assert.equal((await fetch(fnUrl, { headers: htmlHeaders })).status, 500)
  await writeFile(functionHtml + ".gz", fallback)
  await writeFile(configFile, "{}")
  await assert.rejects(docs("deploy", "verify", "vercel", "--hybrid"), /Deployment files differ/)
  await writeFile(
    join(root, "content/pages/guide/welcome.md"),
    "# Welcome back\n\nA revised public guide.\n",
  )
  const next = await docs("build", "--ssr")
  assert.notEqual(next.buildRevision, node.buildRevision)
  assert.deepEqual(
    await docs("deploy", "verify", "static", "--revision", staticSite.buildRevision),
    staticSite,
  )
})
