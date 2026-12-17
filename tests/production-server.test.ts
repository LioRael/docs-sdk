import assert from "node:assert/strict"
import { execFile, spawn } from "node:child_process"
import { once } from "node:events"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import test from "node:test"
import { promisify } from "node:util"
import { serveSite } from "../packages/cli/src/site-server.ts"
import { openSiteSsr } from "../packages/site/src/server-renderer.ts"

const cli = resolve("packages/cli/dist/cli.js")
const run = promisify(execFile)

test("docs start renders each page request from the deployed SSR build and serves only published files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-ssr-source-"))
  const deploy = await mkdtemp(join(tmpdir(), "docs-ssr-deploy-"))
  t.after(() =>
    Promise.all([root, deploy].map((path) => rm(path, { force: true, recursive: true }))),
  )
  for (const directory of ["content/pages/guide", "public", "site"])
    await mkdir(join(root, directory), { recursive: true })
  await writeFile(
    join(root, "content/pages/guide/start.md"),
    "# Start here\n\nThe deployed handbook.\n\n```ts\nconst text = '<name>&copy;</name>'\n```\n",
  )
  await writeFile(join(root, "public/chime.wav"), "0123456789")
  await writeFile(
    join(root, "docs.config.ts"),
    `export default { site: { url: "https://example.com/handbook" },
    redirects: [{ from: "/old/", to: "/guide/start/#body" }] }`,
  )
  await writeFile(
    join(root, "site/render-page.ts"),
    `let requests = 0
    export default function page({ renderDefault }) {
      return renderDefault().replace("<html", '<html data-render="' + (++requests) + '"')
    }`,
  )
  const { stdout } = await run(process.execPath, [cli, "build", "--ssr", "--root", root])
  const result = JSON.parse(stdout) as { serverDirectory: string; buildRevision: string }
  const stored = JSON.parse(
    await readFile(join(root, result.serverDirectory, "manifest.json"), "utf8"),
  ) as { codeBlocks: unknown[]; solidStart: boolean }
  assert.equal(stored.codeBlocks.length, 1)
  assert.equal(stored.solidStart, true)
  assert.match(
    await readFile(join(root, result.serverDirectory, "start.mjs"), "utf8"),
    /handleRequest/,
  )
  await cp(join(root, "dist/site"), join(deploy, "dist/site"), {
    recursive: true,
    dereference: true,
  })
  await cp(join(root, result.serverDirectory), join(deploy, result.serverDirectory), {
    recursive: true,
  })
  const child = spawn(process.execPath, [cli, "start", "--root", deploy, "--host", "127.0.0.1"], {
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "ignore", "pipe"],
  })
  const exited = once(child, "exit")
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill()
    await exited
  })
  let origin: string | undefined
  const diagnostics: string[] = []
  for await (const line of createInterface({ input: child.stderr })) {
    diagnostics.push(line)
    origin = line.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0]
    if (origin) break
  }
  assert.ok(origin, diagnostics.join("\n"))
  const get = (path: string, options?: RequestInit) =>
    fetch(new URL(path, origin), { redirect: "manual", ...options })
  const rootRedirect = await get("?from=root")
  assert.equal(rootRedirect.headers.get("location"), "/handbook/?from=root")
  const page = await get("handbook/guide/start/")
  assert.equal(page.status, 200)
  const html = await page.text()
  const first = Number(/data-render="(\d+)"/.exec(html)?.[1])
  assert.ok(first > 0)
  assert.match(html, /The deployed handbook/)
  assert.match(html, /&lt;name&gt;&amp;copy;&lt;\/name&gt;/)
  assert.match(html, /href="\/handbook\//)
  const head = await get("handbook/guide/start/index.html", {
    method: "HEAD",
    headers: { "accept-encoding": "identity" },
  })
  assert.equal(head.status, 200)
  assert.ok(Number(head.headers.get("content-length")) > 0)
  assert.equal(await head.text(), "")
  const home = await (await get("handbook/index.html")).text()
  assert.match(home, new RegExp(`data-render="${first + 2}"`))
  assert.match(home, /The deployed handbook/)
  for (const encoding of ["br", "gzip"]) {
    const delivered = await get("handbook/guide/start/", {
      headers: { "accept-encoding": encoding, "if-none-match": "*" },
    })
    assert.equal(delivered.status, 200)
    assert.equal(delivered.headers.get("content-encoding"), encoding)
    assert.equal(delivered.headers.get("cache-control"), "no-cache")
    assert.equal(delivered.headers.get("etag"), null)
    assert.equal(delivered.headers.get("vary"), "Accept, Save-Data, Accept-Encoding")
    assert.match(await delivered.text(), /The deployed handbook/)
  }
  const compressedHead = await get("handbook/guide/start/", {
    method: "HEAD",
    headers: { "accept-encoding": "br" },
  })
  assert.equal(compressedHead.status, 200)
  assert.equal(compressedHead.headers.get("content-encoding"), "br")
  assert.equal(compressedHead.headers.get("content-length"), null)
  assert.equal(await compressedHead.text(), "")
  const unacceptable = await get("handbook/guide/start/", {
    headers: { "accept-encoding": "identity;q=0, br;q=0, gzip;q=0" },
  })
  assert.equal(unacceptable.status, 406)
  assert.equal(unacceptable.headers.get("cache-control"), "no-store")

  assert.equal(
    (await get("handbook/guide/start?lang=en")).headers.get("location"),
    "/handbook/guide/start/?lang=en",
  )
  for (const path of ["old", "old/", "old/index.html"]) {
    const redirect = await get("handbook/" + path + "?from=manual")
    assert.equal(redirect.status, 301)
    assert.equal(redirect.headers.get("location"), "/handbook/guide/start/?from=manual#body")
  }
  const media = await get("handbook/chime.wav", { headers: { range: "bytes=3-6" } })
  assert.equal(media.status, 206)
  assert.equal(await media.text(), "3456")
  const manifest = await get("handbook/manifest.json")
  assert.equal((await manifest.json()).buildRevision, result.buildRevision)
  assert.equal((await get("handbook/artifacts.json")).status, 200)
  await writeFile(join(deploy, "dist/site/unpublished.txt"), "unpublished")
  await rm(join(deploy, "dist/site/chime.wav"))
  await symlink(
    join(deploy, result.serverDirectory, "render.mjs"),
    join(deploy, "dist/site/chime.wav"),
  )
  for (const path of [
    "guide/start/",
    "handbook/missing/",
    "handbook/chime.wav",
    "handbook/unpublished.txt",
    "handbook/server/render.mjs",
  ]) {
    const missing = await get(path)
    assert.equal(missing.status, 404, path)
    assert.match(await missing.text(), /Page not found/)
  }
  const post = await get("handbook/guide/start/", { method: "POST" })
  assert.equal(post.status, 405)
  assert.equal(post.headers.get("allow"), "GET, HEAD")
  await rm(join(deploy, result.serverDirectory), { recursive: true })
  await assert.rejects(serveSite(deploy, { port: 0 }), /docs build --ssr/)
})

test("an empty SSR site forwards the index to its mounted manifest", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-ssr-empty-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  await writeFile(
    join(root, "docs.config.ts"),
    'export default { site: { url: "https://example.com/base" } }',
  )
  await run(process.execPath, [cli, "build", "--ssr", "--root", root])
  const manifest = JSON.parse(await readFile(join(root, "dist/site/manifest.json"), "utf8")) as {
    documents: unknown[]
  }
  assert.deepEqual(manifest.documents, [])
  const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
  t.after(() => server.close())
  for (const path of ["base/", "base/index.html"]) {
    const response = await fetch(new URL(path, server.url), { redirect: "manual" })
    assert.equal(response.status, 302)
    assert.equal(response.headers.get("location"), "/base/manifest.json")
  }
})

test("docs start validates explicit and environment ports before opening the publication", async () => {
  for (const [args, port] of [
    [["--port", "65536"], "0"],
    [[], "three"],
  ] as const) {
    await assert.rejects(
      run(process.execPath, [cli, "start", ...args], { env: { ...process.env, PORT: port } }),
      (error: Error & { stderr?: string }) =>
        error.stderr?.includes("TCP port from 0 to 65535") === true,
    )
  }
})

test("Site SSR initializes native Context from each request without caching preference markup", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-ssr-preferences-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"))
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"
    const density = defineContextKey({
      id: "density", default: "full", values: ["full", "compact"], persistence: "cookie", url: true,
    })
    const layout = defineContextKey({ id: "layout", default: "stack", values: ["stack", "columns"] })
    export default {
      site: {
        url: "https://example.com/handbook",
        persistenceId: "test.site.preferences",
        context: defineContext({ keys: [density, layout], grants: { "/guide/read/": { read: ["density", "layout"] } } }),
      },
    }`,
  )
  await writeFile(
    join(root, "content/pages/guide/read.tsx"),
    `export const meta = { title: "Reading preferences" }
    export const projection = { markdown: "This page can use a request preference." }
    export default function ReadingPage({ docsContext }) {
      return <p data-preference={docsContext.get("density")} data-reading-layout={docsContext.get("layout")}>Reading density</p>
    }`,
  )
  const { stdout } = await run(process.execPath, [cli, "build", "--ssr", "--root", root])
  const { serverDirectory, buildRevision } = JSON.parse(stdout) as {
    serverDirectory: string
    buildRevision: string
  }
  const renderer = await openSiteSsr(join(root, serverDirectory), buildRevision)
  const unchanged = renderer("/guide/read/", false)
  assert.ok(unchanged)
  assert.match(unchanged, /data-preference="full"/)
  assert.equal(renderer("/missing/", false), undefined)
  const staticHtml = await readFile(join(root, "dist/site/guide/read/index.html"), "utf8")
  assert.match(staticHtml, /data-preference="full"/)
  assert.doesNotMatch(staticHtml, /data-docs-context-snapshot/)
  const { createPersistenceRuntime } = await import("@docs-sdk-dev/core/context")
  const { createCookiePersistenceAdapter } = await import("@docs-sdk-dev/web/persistence")
  let cookie = ""
  const persistence = createPersistenceRuntime({
    projectId: "test.site.preferences",
    adapters: [
      createCookiePersistenceAdapter({
        readCookie: () => "",
        writeCookie: (value) => {
          cookie = value.split(";")[0]!
        },
      }),
    ],
  })
  persistence.bind({ id: "density", policy: "cookie", validate: (value) => value }).set("compact")
  assert.ok(cookie)
  persistence.dispose()

  const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
  t.after(() => server.close())
  const path = server.url + "handbook/guide/read/"
  const [personal, anonymous, explicit, corrupted] = await Promise.all([
    fetch(path, { headers: { cookie, "accept-encoding": "br", "if-none-match": "*" } }),
    fetch(path),
    fetch(path + "?ctx.density=full&ctx.layout=columns", { headers: { cookie } }),
    fetch(path, { headers: { cookie: cookie.replace(/=.*/, "=%zz") } }),
  ])
  for (const response of [personal, anonymous, explicit, corrupted]) {
    assert.equal(response.status, 200)
    assert.equal(response.headers.get("cache-control"), "private, no-store")
    assert.match(response.headers.get("vary") ?? "", /\bCookie\b/)
    assert.equal(response.headers.get("set-cookie"), null)
    assert.equal(response.headers.get("content-encoding"), null)
    assert.equal(response.headers.get("etag"), null)
  }
  const html = await personal.text()
  assert.match(html, /data-preference="compact"/)
  assert.match(html, /data-docs-context-snapshot=/)
  assert.match(html, /rel="canonical" href="https:\/\/example\.com\/handbook\/guide\/read\/"/)
  for (const response of [anonymous, explicit, corrupted]) {
    const result = await response.text()
    assert.match(result, /data-preference="full"/)
    assert.match(result, /data-reading-layout="stack"/)
  }
  assert.match(
    await (await fetch(path, { headers: { cookie } })).text(),
    /data-preference="compact"/,
  )
})
