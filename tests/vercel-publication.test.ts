import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createServer } from "node:http"
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import test from "node:test"
import { buildSite } from "../packages/cli/src/operations.ts"

test("Vercel build output serves static bytes and a revision-pinned Node reader", async t => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/vercel-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/start.md"), "# Start\n\nOpen the gate.")
  await writeFile(resolve(root, "content/project.ts"), 'export const collections = () => ({})\nexport const redirects = [{from:"/old/", to:"/guide/start/"}]')
  await buildSite(root)
  const output = resolve(root, "output")
  execFileSync(process.execPath, ["examples/react/vercel/build.mjs", resolve(root, "dist/site"), output])
  const fn = resolve(output, "functions/api/document.func")
  const config = JSON.parse(await readFile(resolve(fn, ".vc-config.json"), "utf8"))
  const routes = JSON.parse(await readFile(resolve(output, "config.json"), "utf8")).routes
  assert.deepEqual(routes.find((r: { src?: string }) => r.src && new RegExp(r.src).test("/old/")).headers, { Location: "/guide/start/" })
  assert.deepEqual(await readFile(resolve(output, "static/guide/start/index.html")), await readFile(resolve(root, "dist/site/guide/start/index.html")))
  const previousPin = process.env.INVENTORY_SHA256
  process.env.INVENTORY_SHA256 = config.environment.INVENTORY_SHA256
  t.after(() => { if (previousPin === undefined) delete process.env.INVENTORY_SHA256; else process.env.INVENTORY_SHA256 = previousPin })
  const { default: handler } = await import(pathToFileURL(resolve(fn, config.handler)).href)
  const server = createServer(handler)
  await new Promise<void>(done => server.listen(0, "127.0.0.1", done))
  t.after(() => new Promise<void>(done => server.close(() => done())))
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const endpoint = "http://127.0.0.1:" + address.port + "/api/document"
  const page = await fetch(endpoint + "?route=/guide/start/")
  assert.equal(page.status, 200)
  assert.equal(page.headers.get("content-type"), "text/markdown; charset=utf-8")
  const manifest = JSON.parse(await readFile(resolve(output, "static/manifest.json"), "utf8"))
  assert.equal(page.headers.get("x-docs-build-revision"), manifest.buildRevision)
  assert.equal(await page.text(), await readFile(resolve(output, "static", manifest.documents[0].markdown), "utf8"))
  assert.equal((await fetch(endpoint + "?route=/missing/")).status, 404)
  assert.equal((await fetch(endpoint)).status, 400)
})
