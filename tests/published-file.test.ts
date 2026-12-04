import assert from "node:assert/strict"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { createServer, request } from "node:http"
import { once } from "node:events"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { brotliDecompressSync, gunzipSync } from "node:zlib"
import { sendAsset } from "../packages/site/src/published-file.ts"

test("Site transport negotiates encodings and preserves protected and ranged delivery", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-published-file-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const body = Buffer.from(JSON.stringify({ docs: "Reading documentation ".repeat(200) }))
  const file = join(directory, "asset")
  await writeFile(file, body)
  const immutable = "public, max-age=31536000, immutable"
  const privateCache = "private, no-store"
  const server = createServer((incoming, outgoing) => {
    const protectedAsset = incoming.url === "/protected"
    const media = incoming.url === "/media"
    void sendAsset(
      incoming,
      outgoing,
      file,
      media ? "video/mp4" : "application/json",
      body.byteLength,
      protectedAsset ? privateCache : immutable,
      protectedAsset ? { vary: "Authorization, Cookie" } : { vary: "Accept", etag: 'W/"revision"' },
    )
  }).listen(0, "127.0.0.1")
  await once(server, "listening")
  t.after(() => new Promise<void>((done) => server.close(() => done())))
  const address = server.address()
  assert.ok(address && typeof address !== "string")
  const { port } = address

  function get(path: string, encoding: string, method = "GET", range?: string, validator?: string) {
    return new Promise<{
      status?: number
      headers: import("node:http").IncomingHttpHeaders
      bytes: Buffer
    }>((done, fail) => {
      const pending = request(
        {
          host: "127.0.0.1",
          port,
          path,
          method,
          headers: {
            "accept-encoding": encoding,
            ...(range && { range }),
            ...(validator && { "if-none-match": validator }),
          },
        },
        async (response) => {
          try {
            const chunks = []
            for await (const chunk of response) chunks.push(chunk)
            done({
              status: response.statusCode,
              headers: response.headers,
              bytes: Buffer.concat(chunks),
            })
          } catch (error) {
            fail(error)
          }
        },
      )
      pending.once("error", fail).end()
    })
  }

  const [
    brotli,
    gzip,
    identity,
    head,
    excluded,
    wildcard,
    restricted,
    media,
    mediaHead,
    outside,
    unchanged,
  ] = await Promise.all([
    get("/public", "gzip, br"),
    get("/public", "br;q=0.5, gzip"),
    get("/public", "gzip;q=0, br;q=0"),
    get("/public", "br", "HEAD"),
    get("/public", "identity;q=0, gzip;q=0, br;q=0"),
    get("/public", "*;q=1, br;q=0"),
    get("/protected", "br, gzip", "GET", undefined, "*"),
    get("/media", "br, gzip", "GET", "bytes=2-5"),
    get("/media", "br, gzip", "HEAD", "bytes=2-5"),
    get("/media", "br, gzip", "GET", "bytes=99999-"),
    get("/public", "br, gzip", "GET", undefined, '"older", "revision"'),
  ])

  assert.equal(brotli.headers["content-encoding"], "br")
  assert.equal(gzip.headers["content-encoding"], "gzip")
  assert.equal(wildcard.headers["content-encoding"], "gzip")
  assert.deepEqual(brotliDecompressSync(brotli.bytes), body)
  assert.deepEqual(gunzipSync(gzip.bytes), body)
  assert.ok(brotli.bytes.length < body.length)
  assert.ok(gzip.bytes.length < body.length)
  for (const response of [brotli, gzip, identity, head]) {
    assert.equal(response.status, 200)
    assert.equal(response.headers.vary, "Accept, Accept-Encoding")
    assert.equal(response.headers["cache-control"], immutable)
  }
  assert.equal(identity.headers["content-encoding"], undefined)
  assert.equal(Number(identity.headers["content-length"]), body.length)
  assert.deepEqual(identity.bytes, body)
  assert.equal(head.headers["content-encoding"], "br")
  assert.equal(head.headers["content-length"], undefined)
  assert.equal(head.bytes.length, 0)
  assert.equal(excluded.status, 406)
  assert.equal(excluded.headers["cache-control"], "no-store")
  assert.equal(unchanged.status, 304)
  assert.equal(unchanged.headers.etag, 'W/"revision"')
  assert.equal(unchanged.headers.vary, "Accept, Accept-Encoding")
  assert.equal(unchanged.bytes.length, 0)
  assert.equal(restricted.status, 200)
  assert.equal(restricted.headers.etag, undefined)
  assert.equal(restricted.headers["cache-control"], privateCache)
  assert.equal(restricted.headers.vary, "Authorization, Cookie")
  assert.equal(restricted.headers["content-encoding"], undefined)
  assert.deepEqual(restricted.bytes, body)
  assert.equal(media.status, 206)
  assert.equal(media.headers["content-range"], `bytes 2-5/${body.length}`)
  assert.equal(media.headers["content-encoding"], undefined)
  assert.deepEqual(media.bytes, body.subarray(2, 6))
  assert.equal(mediaHead.status, 200)
  assert.equal(Number(mediaHead.headers["content-length"]), body.length)
  assert.equal(mediaHead.bytes.length, 0)
  assert.equal(outside.status, 416)
})
