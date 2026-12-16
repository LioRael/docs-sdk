import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { createServer, type RequestListener } from "node:http"
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import test from "node:test"
import { buildSite } from "../packages/cli/src/operations.ts"

test("Vercel build output keeps independent static and Node reader releases", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/vercel-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  const source = resolve(root, "content/pages/guide/start.md")
  await writeFile(source, "# Start\n\n## Details\n\nOpen the gate.")
  const external = "https://legacy.example/manual?edition=1#start"
  const destination = "/guide/start/?view=compact#details"
  await writeFile(
    resolve(root, "docs.config.ts"),
    `
    export const collections = () => ({})
    export const site = { url: "https://example.test/docs" }
    export const redirects = ${JSON.stringify([
      { from: "/old/", to: destination },
      { from: "/external/", to: external },
    ])}

export default { collections: Object.values(collections()), site, redirects }
`,
  )
  const site = resolve(root, "dist/site")
  const buildScript = "examples/react/vercel/build.mjs"
  const inventoryDigest = async () =>
    createHash("sha256")
      .update(await readFile(resolve(site, "artifacts.json")))
      .digest("hex")
  async function startReader(output: string, pin: string) {
    const fn = resolve(output, "functions/api/document.func")
    const config = JSON.parse(await readFile(resolve(fn, ".vc-config.json"), "utf8")) as {
      handler: string
      environment: { INVENTORY_SHA256: string }
    }
    assert.equal(config.environment.INVENTORY_SHA256, pin)
    const previousPin = process.env.INVENTORY_SHA256
    process.env.INVENTORY_SHA256 = config.environment.INVENTORY_SHA256
    const { default: handler } = (await import(
      pathToFileURL(resolve(fn, config.handler)).href
    ).finally(() => {
      if (previousPin === undefined) delete process.env.INVENTORY_SHA256
      else process.env.INVENTORY_SHA256 = previousPin
    })) as { default: RequestListener }
    const server = createServer(handler)
    await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
    t.after(() => new Promise<void>((done) => server.close(() => done())))
    const address = server.address()
    assert.ok(address && typeof address === "object")
    return "http://127.0.0.1:" + address.port + "/api/document"
  }

  await buildSite(root)
  const firstPin = await inventoryDigest()
  const output = resolve(root, "output")
  execFileSync(process.execPath, [buildScript, site, output, firstPin])
  const routes = (
    JSON.parse(await readFile(resolve(output, "config.json"), "utf8")) as {
      routes: { src?: string; headers?: unknown }[]
    }
  ).routes
  const redirectHeaders = (path: string) =>
    routes.find((r: { src?: string }) => r.src && new RegExp(r.src).test(path))!.headers
  assert.deepEqual(redirectHeaders("/docs/old/"), { Location: "/docs" + destination })
  assert.deepEqual(redirectHeaders("/docs/external/"), { Location: external })
  const staticRoot = resolve(output, "static/docs")
  assert.deepEqual(
    await readFile(resolve(staticRoot, "guide/start/index.html")),
    await readFile(resolve(site, "guide/start/index.html")),
  )

  await writeFile(source, "# Start\n\n## Details\n\nClose the gate.")
  await buildSite(root)
  const secondPin = await inventoryDigest()
  assert.notEqual(secondPin, firstPin)
  const nextOutput = resolve(root, "next-output")
  const wrongPin = spawnSync(process.execPath, [buildScript, site, nextOutput, firstPin], {
    encoding: "utf8",
  })
  assert.equal(wrongPin.status, 1)
  assert.match(wrongPin.stderr, /Publication inventory SHA-256 differs from the expected pin/)
  await assert.rejects(readdir(nextOutput), { code: "ENOENT" })
  execFileSync(process.execPath, [buildScript, site, nextOutput])

  const endpoint = await startReader(output, firstPin)
  const nextEndpoint = await startReader(nextOutput, secondPin)
  const route = "?route=/docs/guide/start/"
  const [page, nextPage] = await Promise.all([fetch(endpoint + route), fetch(nextEndpoint + route)])
  assert.equal(page.status, 200)
  assert.equal(page.headers.get("content-type"), "text/markdown; charset=utf-8")
  type Manifest = { buildRevision: string; documents: { markdown: string }[] }
  const manifest = JSON.parse(
    await readFile(resolve(staticRoot, "manifest.json"), "utf8"),
  ) as Manifest
  assert.equal(page.headers.get("x-docs-build-revision"), manifest.buildRevision)
  const markdown = await page.text()
  assert.match(markdown, /Open the gate/)
  assert.equal(
    markdown,
    await readFile(resolve(staticRoot, manifest.documents[0].markdown), "utf8"),
  )
  assert.equal(nextPage.status, 200)
  const nextManifest = JSON.parse(
    await readFile(resolve(nextOutput, "static/docs/manifest.json"), "utf8"),
  ) as Manifest
  assert.notEqual(nextManifest.buildRevision, manifest.buildRevision)
  assert.equal(nextPage.headers.get("x-docs-build-revision"), nextManifest.buildRevision)
  assert.match(await nextPage.text(), /Close the gate/)
  const head = await fetch(endpoint + route, { method: "HEAD" })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get("x-docs-build-revision"), manifest.buildRevision)
  assert.equal(await head.text(), "")
  const externalRedirect = await fetch(endpoint + "?route=/docs/external/", { redirect: "manual" })
  assert.equal(externalRedirect.status, 308)
  assert.equal(externalRedirect.headers.get("location"), external)
  const localRedirect = await fetch(endpoint + "?route=/docs/old/", { redirect: "manual" })
  assert.equal(localRedirect.status, 308)
  assert.equal(
    localRedirect.headers.get("location"),
    "?route=" + encodeURIComponent("/docs" + destination),
  )
  const followed = await fetch(endpoint + "?route=/docs/old/")
  assert.equal(followed.status, 200)
  assert.equal(await followed.text(), markdown)
  assert.equal((await fetch(endpoint + "?route=/docs/missing/")).status, 404)
  assert.equal((await fetch(endpoint)).status, 400)
})
