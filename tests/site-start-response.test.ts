import assert from "node:assert/strict"
import type { AsyncLocalStorage } from "node:async_hooks"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { pathToFileURL } from "node:url"
import { openStart, startFile } from "../packages/site/src/start.ts"

test("static Start rendering keeps request scope and response text semantics", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-start-response-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    join(root, startFile),
    `import { AsyncLocalStorage } from "node:async_hooks"
export const scope = new AsyncLocalStorage()
export function handleRequest(request, {context}) {
  return scope.run(request, () => {
    if (new URL(request.url).pathname === "/missing")
      return new Response(null, {status: 404})
    try {
      return new Response(context.renderPage())
    } catch {
      return new Response(null, {status: 500})
    }
  })
}`,
  )
  const fixture = pathToFileURL(join(root, startFile))
  fixture.searchParams.set("revision", "fixture")
  const { scope } = (await import(fixture.href)) as { scope: AsyncLocalStorage<Request> }
  const standard = await openStart(root, "fixture")
  const capture = await openStart(root, "fixture", { captureHtml: true })
  const request = new Request("https://docs.example/guide/")
  const render = () => {
    assert.equal(scope.getStore(), request)
    return "\uFEFFA\uD800中文😀"
  }
  assert.equal(await standard(request, render), "A\uFFFD中文😀")
  assert.equal(await capture(request, render), await standard(request, render))
  assert.equal(await capture(request, () => ""), "")
  const failure = new Error("render failed")
  await assert.rejects(
    capture(request, () => {
      throw failure
    }),
    (error) => error === failure,
  )
  await assert.rejects(
    capture(new Request("https://docs.example/missing"), () => "not rendered"),
    /Solid Start could not render \/missing: 404/,
  )
})
