import assert from "node:assert/strict"
import { once } from "node:events"
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { updateGitSource } from "../packages/node/src/source-operations.ts"

test("an authorized HTTP sync pins bytes and a fresh build reads selected articles offline", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-http-source-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await cp("examples/http-source", root, { recursive: true })
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await writeFile(join(root, "docs.inputs.json"), '{"schemaVersion":1,"include":[]}')
  let hits = 0,
    redirect = false
  let body = JSON.stringify([
    { id: "intro", title: "Getting started", body: "Offline excerpt.", published: true },
    { id: "draft", title: "Draft", body: "Unpublished.", published: false },
  ])
  const token = "fixture-http-test-token"
  const server = createServer((request, response) => {
    hits++
    if (request.headers.authorization !== "Bearer " + token) {
      response.writeHead(401).end()
      return
    }
    if (redirect) {
      response.writeHead(302, { location: "/redirect-target" }).end()
      return
    }
    response.writeHead(200, { "content-type": "application/json" }).end(body)
  }).listen(0, "127.0.0.1")
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  await once(server, "listening")
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const url = "http://127.0.0.1:" + address.port + "/articles"
  const config = JSON.parse(await readFile(join(root, "docs.sources.json"), "utf8")) as {
    sources: Record<string, unknown>
  }
  config.sources.articles = { kind: "http-json", url, bearerEnv: "DOCS_TEST_ARTICLE_AUTH" }
  await writeFile(join(root, "docs.sources.json"), JSON.stringify(config))
  const old = process.env.DOCS_TEST_ARTICLE_AUTH
  t.after(() => {
    if (old === undefined) delete process.env.DOCS_TEST_ARTICLE_AUTH
    else process.env.DOCS_TEST_ARTICLE_AUTH = old
  })
  delete process.env.DOCS_TEST_ARTICLE_AUTH
  const sync = () => updateGitSource(root, "articles", "sync")
  const restore = () => updateGitSource(root, "articles", "restore")
  await assert.rejects(sync, { code: "DOCS_HTTP_SOURCE" })
  assert.equal(hits, 0)
  process.env.DOCS_TEST_ARTICLE_AUTH = token
  const result = await sync()
  assert.ok(result.revision)
  const lock = await readFile(join(root, result.lock), "utf8")
  assert.ok(!lock.includes(token) && !lock.includes("Offline excerpt."))
  delete process.env.DOCS_TEST_ARTICLE_AUTH
  await restore()
  const snapshot = await capture(root)
  const docs = await project(snapshot, await loadProject(root, snapshot)).compile()
  assert.deepEqual(
    docs.map((d) => d.route),
    ["/articles/intro/"],
  )
  assert.match(docs[0]!.sections[0]!.artifacts[0]!.markdown, /Offline excerpt/)
  assert.equal(hits, 1)
  const cache = join(root, ".docs-sdk/http", result.revision)
  await writeFile(cache, "{}")
  await assert.rejects(capture(root), { code: "DOCS_HTTP_SOURCE" })
  process.env.DOCS_TEST_ARTICLE_AUTH = token
  const original = body
  body = "[]"
  await assert.rejects(restore, /differ from the tracked revision/)
  assert.equal(await readFile(join(root, result.lock), "utf8"), lock)
  body = original
  await restore()
  await capture(root)
  redirect = true
  await assert.rejects(sync, /status 302/)
  assert.equal(hits, 4)
})

test("cursor sync fixes an entire batch to one revision and preserves the old lock on page failures", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-paged-http-"))
  const query = "private-fixture-cursor"
  const observed: string[] = []
  let mode = "normal"
  const server = createServer((request, response) => {
    const url = new URL(request.url!, "http://localhost")
    observed.push(url.search)
    if (mode === "stall") return
    const last = url.searchParams.has("after")
    if (last && mode === "fail") {
      response.writeHead(503).end()
      return
    }
    response.end(
      JSON.stringify({
        articles: [{ id: last ? "second" : "first" }],
        next: !last || mode === "loop" ? query : null,
      }),
    )
  }).listen(0, "127.0.0.1")
  t.after(async () => {
    server.closeAllConnections()
    server.close()
    await rm(root, { recursive: true, force: true })
  })
  await once(server, "listening")
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const spec = {
    kind: "http-json",
    url: "http://127.0.0.1:" + address.port + "/posts",
    pagination: { items: "articles", next: "next", parameter: "after" },
    timeoutMs: 3000,
  }
  const configure = () =>
    writeFile(
      join(root, "docs.sources.json"),
      JSON.stringify({ schemaVersion: 1, sources: { cms: spec } }),
    )
  await configure()
  const update = () => updateGitSource(root, "cms", "sync")
  const first = await update()
  const lockPath = join(root, first.lock)
  const lock = await readFile(lockPath, "utf8")
  assert.deepEqual(observed, ["", "?after=" + query])
  assert.equal(lock.includes(query), false)
  assert.equal(JSON.parse(lock).pages.length, 2)
  assert.deepEqual(JSON.parse((await capture(root)).files.get("sources/cms/snapshot.json")!.text), [
    { id: "first" },
    { id: "second" },
  ])
  for (const [failure, message] of [
    ["loop", /fresh string cursor/],
    ["fail", /status 503/],
  ] as const) {
    mode = failure
    await assert.rejects(update, message)
    assert.equal(await readFile(lockPath, "utf8"), lock)
  }
  mode = "stall"
  spec.timeoutMs = 50
  await configure()
  await assert.rejects(update, { name: "TimeoutError" })
  assert.equal(await readFile(lockPath, "utf8"), lock)
  assert.equal((await updateGitSource(root, "cms", "restore")).revision, first.revision)
})

test("read-only HTTP retries transient status within its deadline and leaves longer waits to the caller", async () => {
  const { readHttpResponse } = await import("../packages/node/src/source-http-response.ts")
  let requests = 0
  const result = await readHttpResponse(async () =>
    ++requests === 1
      ? new Response(null, { status: 429, headers: { "retry-after": "0" } })
      : Response.json({ complete: true }),
  )
  assert.equal(requests, 2)
  assert.deepEqual(await result.json(), { complete: true })
  for (const [status, after] of [
    [403, "0"],
    [503, "60"],
  ] as const) {
    requests = 0
    assert.equal(
      (
        await readHttpResponse(async () => {
          requests++
          return new Response(null, { status, headers: { "retry-after": after } })
        })
      ).status,
      status,
    )
    assert.equal(requests, 1)
  }
  const controller = new AbortController()
  let called!: () => void
  const entered = new Promise<void>((r) => {
    called = r
  })
  const pending = readHttpResponse(async () => {
    called()
    return new Response(null, { status: 503, headers: { "retry-after": "1" } })
  }, controller.signal)
  await entered
  controller.abort()
  await assert.rejects(pending, { name: "AbortError" })
})
