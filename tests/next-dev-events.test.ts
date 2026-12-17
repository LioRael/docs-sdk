import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { request } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { DocsError } from "@docs-sdk-dev/core"
import { devFailure, devRefreshHint, serveDevEvents } from "../packages/next/src/dev-events.ts"

/** Open the stream and read its messages as they arrive. */
function connect(url: string, headers: Record<string, string> = {}) {
  return new Promise<{
    status: number
    headers: Record<string, string | string[] | undefined>
    next(): Promise<unknown>
    close(): void
  }>((resolve, reject) => {
    const outgoing = request(url, { headers }, (response) => {
      const queue: unknown[] = []
      const waiting: ((message: unknown) => void)[] = []
      let buffer = ""
      response.setEncoding("utf8")
      response.on("data", (chunk: string) => {
        buffer += chunk
        let end
        while ((end = buffer.indexOf("\n\n")) >= 0) {
          const event = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          if (!event.startsWith("data: ")) continue
          const message = JSON.parse(event.slice(6)) as unknown
          const done = waiting.shift()
          if (done) done(message)
          else queue.push(message)
        }
      })
      resolve({
        status: response.statusCode!,
        headers: response.headers,
        next: () =>
          queue.length
            ? Promise.resolve(queue.shift())
            : new Promise((done) => {
                waiting.push(done)
              }),
        close: () => outgoing.destroy(),
      })
    })
    outgoing.on("error", reject)
    outgoing.end()
  })
}

test("dev events announce builds and failures, and replay the current state to a new page", async () => {
  const events = await serveDevEvents()
  try {
    assert.match(events.url, /^http:\/\/127\.0\.0\.1:\d+\/__docs\/events$/)
    assert.equal(events.listeners(), 0)
    events.built("a".repeat(64), 2)
    const page = await connect(events.url, { origin: "http://localhost:3000" })
    assert.equal(page.status, 200)
    assert.equal(page.headers["content-type"], "text/event-stream")
    assert.equal(page.headers["access-control-allow-origin"], "http://localhost:3000")
    // A page that connects after a build still learns which revision is current.
    assert.deepEqual(await page.next(), { type: "built", revision: "a".repeat(64), documents: 2 })
    assert.equal(events.listeners(), 1, "devNext counts the pages listening for builds")

    events.failed(
      new DocsError("DOCS_REFERENCE_UNKNOWN", "Unresolved link.", { source: "a.md", line: 3 }),
    )
    assert.deepEqual(await page.next(), {
      type: "failed",
      code: "DOCS_REFERENCE_UNKNOWN",
      message: "Unresolved link.",
      source: "a.md",
      line: 3,
    })
    const late = await connect(events.url)
    assert.equal(late.headers["access-control-allow-origin"], undefined)
    assert.equal(((await late.next()) as { type: string }).type, "built")
    assert.equal(((await late.next()) as { type: string }).type, "failed")

    events.built("b".repeat(64), 3)
    assert.deepEqual(await page.next(), { type: "built", revision: "b".repeat(64), documents: 3 })
    assert.deepEqual(await late.next(), { type: "built", revision: "b".repeat(64), documents: 3 })
    late.close()
    page.close()

    // After a success the failure is no longer replayed.
    const fresh = await connect(events.url)
    events.built("c".repeat(64), 3)
    assert.equal(((await fresh.next()) as { revision: string }).revision, "b".repeat(64))
    assert.equal(((await fresh.next()) as { revision: string }).revision, "c".repeat(64))
    fresh.close()
  } finally {
    await events.close()
  }
})

test("dev events allow only loopback page origins and the stream's own host", async () => {
  const events = await serveDevEvents()
  try {
    for (const origin of ["http://127.0.0.1:3000", "http://[::1]:3000", "https://localhost"]) {
      const page = await connect(events.url, { origin })
      assert.equal(page.headers["access-control-allow-origin"], origin)
      page.close()
    }
    for (const origin of ["https://example.com", "http://localhost.example.com", "null"]) {
      const page = await connect(events.url, { origin })
      assert.equal(page.headers["access-control-allow-origin"], undefined, origin)
      page.close()
    }
    const rebound = await connect(events.url, { host: "attacker.example" })
    assert.equal(rebound.status, 421)
    rebound.close()
    const other = await connect(events.url.replace("/__docs/events", "/"))
    assert.equal(other.status, 404)
    other.close()
  } finally {
    await events.close()
  }
})

test("a failed build reports its message and location without a stack", () => {
  const failure = devFailure(new Error("Boom"))
  assert.deepEqual(failure, { type: "failed", code: "DOCS_BUILD_FAILED", message: "Boom" })
  assert.deepEqual(devFailure("text"), {
    type: "failed",
    code: "DOCS_BUILD_FAILED",
    message: "text",
  })
})

test("devNext hints at DocsDevRefresh only when the root layout leaves it out", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-next-hint-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  assert.equal(await devRefreshHint(root), undefined, "no root layout, no hint")
  await mkdir(join(root, "src/app"), { recursive: true })
  await writeFile(
    join(root, "src/app/layout.tsx"),
    "export default ({ children }) => <html><body>{children}</body></html>",
  )
  const hint = await devRefreshHint(root)
  assert.match(hint ?? "", /src\/app\/layout\.tsx doesn't render DocsDevRefresh/)
  assert.match(hint ?? "", /@docs-sdk-dev\/next\/server/)
  await writeFile(
    join(root, "src/app/layout.tsx"),
    'import { DocsDevRefresh } from "@docs-sdk-dev/next/server"\nexport default ({ children }) => <html><body>{children}<DocsDevRefresh docs={docs} /></body></html>',
  )
  assert.equal(await devRefreshHint(root), undefined)
})
