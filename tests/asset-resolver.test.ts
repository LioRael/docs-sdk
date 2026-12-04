import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import test from "node:test"
import { createAssetResolver } from "@docs-sdk-dev/node/assets"
import { publicAddress } from "@docs-sdk-dev/node/internal/remote-asset"

const png = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)
const sha256 = createHash("sha256").update(png).digest("hex")
const approved = "https://cdn.example.com"
const url = approved + "/signed?token=never-log"

test("asset resolver uses captured inputs, verifies media and shares identical payloads", async () => {
  const seen: string[] = []
  const assets = createAssetResolver({
    cacheBytes: 32,
    async read(path) {
      seen.push(path)
      return { text: "", revision: sha256, bytes: () => png.slice() }
    },
  })
  let transforms = 0
  const transform = {
    id: "normalize",
    version: "1",
    async transform({ bytes }: { bytes: Uint8Array }) {
      transforms++
      return { bytes, mediaType: "image/png" as const }
    },
  }
  const file = {
    id: "hero",
    kind: "file",
    path: "images/hero.png",
    mediaType: "image/png",
    sha256,
  } as const
  const first = await assets.resolve(file, { transform })
  first.asset.bytes[0] = 0
  const second = await assets.resolve({ ...file, access: "member" }, { transform })
  const third = await assets.resolve({
    id: "badge",
    kind: "generated",
    revision: "badge@1",
    mediaType: "image/png",
    generate: () => png,
  })
  assert.deepEqual(seen, ["images/hero.png", "images/hero.png"])
  assert.equal(transforms, 1)
  assert.deepEqual(second.asset.bytes, png)
  assert.equal(second.asset.access, "member")
  assert.equal(third.href, second.href)
  assert.equal(second.href, "/resource-assets/media/" + sha256 + ".png")
  assert.deepEqual(second.metadata.source, { kind: "file", path: "images/hero.png" })
  assert.deepEqual(second.metadata.transform, { id: "normalize", version: "1" })
  await assert.rejects(assets.resolve({ ...file, path: "../outside.png" }), {
    code: "DOCS_ASSET_INVALID",
  })
  await assert.rejects(assets.resolve({ ...file, sha256: "0".repeat(64) }), /expected SHA-256/)
  await assert.rejects(assets.resolve({ ...file, mediaType: "image/jpeg" }), /do not match/)
})

test("named external assets read the captured host grant and keep its source identity", async () => {
  const names: string[] = []
  const read = Object.assign(
    async () => {
      throw Error("Unexpected local read")
    },
    {
      async external(name: string) {
        names.push(name)
        return { text: "", revision: sha256, bytes: () => png.slice() }
      },
    },
  )
  const input = {
    id: "cover",
    kind: "external",
    name: "operations-cover",
    mediaType: "image/png",
  } as const
  const result = await createAssetResolver({ read }).resolve(input)
  assert.deepEqual(names, ["operations-cover"])
  assert.deepEqual(result.metadata.source, { kind: "external", name: "operations-cover" })
  assert.equal(result.metadata.inputRevision, sha256)
  await assert.rejects(createAssetResolver().resolve(input), /granted by the captured source host/)
})

test("only approved remote inputs are fetched, with no credentials or signed URLs in results", async () => {
  let reads = 0
  const assets = createAssetResolver({
    remoteOrigins: [approved, "https://127.0.0.1", "https://[::1]"],
    maxBytes: 8,
    cacheBytes: 32,
    async remoteFetch(input, init) {
      reads++
      assert.equal(String(input), url)
      assert.equal(init?.credentials, "omit")
      assert.equal(init?.redirect, "error")
      assert.equal(init?.headers, undefined)
      return new Response(png, { headers: { "content-type": "image/png" } })
    },
  })
  const input = { id: "screenshot", kind: "remote", url, sha256 } as const
  const result = await assets.resolve(input)
  await assets.resolve(input)
  assert.equal(reads, 1)
  assert.equal(result.metadata.source.kind, "remote")
  assert.doesNotMatch(JSON.stringify(result), /never-log|signed\?/)
  for (const url of [
    "https://unapproved.example/file",
    "https://127.0.0.1/secret",
    "https://[::1]/secret",
    "https://user:password@cdn.example.com/file",
  ])
    await assert.rejects(assets.resolve({ ...input, url }), /origin is not approved/)
  assert.equal(reads, 1)
  await assert.rejects(createAssetResolver().resolve(input), /origin is not approved/)
})

test("remote transfers reject invalid types, excess bytes and redirects and redact upstream failures", async () => {
  const input = { id: "screenshot", kind: "remote", url } as const
  for (const response of [
    () => new Response("<html>untrusted</html>", { headers: { "content-type": "text/html" } }),
    () => new Response(new Uint8Array(9), { headers: { "content-type": "image/png" } }),
    () => new Response(Uint8Array.of(1, 2), { headers: { "content-type": "image/png" } }),
    () => Response.redirect("https://different.example/intercept"),
    () => {
      throw Error(url)
    },
  ]) {
    const assets = createAssetResolver({
      remoteOrigins: [approved],
      remoteFetch: async () => response(),
      maxBytes: 8,
    })
    await assert.rejects(
      assets.resolve(input),
      (error: Error) =>
        error.name !== "" && !error.message.includes(url) && !error.message.includes("untrusted"),
    )
  }
  const assets = createAssetResolver({
    remoteOrigins: [approved],
    remoteFetch: () => new Promise(() => {}),
    timeoutMs: 20,
  })
  const keepAlive = setTimeout(() => {}, 90)
  try {
    await assert.rejects(assets.resolve(input), /exceeded the timeout/)
  } finally {
    clearTimeout(keepAlive)
  }
})

test("network policy admits global unicast only", () => {
  for (const address of [
    "0.0.0.0",
    "127.0.0.1",
    "10.0.0.1",
    "100.64.0.1",
    "169.254.169.254",
    "192.168.1.1",
    "198.18.0.1",
    "224.0.0.1",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "fc00::1",
    "fe80::1",
    "2001:db8::1",
    "2002:7f00:1::",
    "3fff::1",
  ])
    assert.equal(publicAddress(address), false, address)
  for (const address of ["1.1.1.1", "8.8.8.8", "2606:4700:4700::1111"])
    assert.equal(publicAddress(address), true, address)
})
