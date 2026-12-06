import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { openDocs } from "@docs-sdk-dev/reader"
import { createAskHandler, type AskInput } from "../packages/reader/src/ask.ts"
import { buildSite } from "../packages/cli/src/operations.ts"

let docs: Awaited<ReturnType<typeof openDocs>>
let directory: string | undefined

test.before(async () => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/ask-ai-"))
  directory = root
  const put = async (file: string, text: string) => {
    await mkdir(join(root, file, ".."), { recursive: true })
    await writeFile(join(root, file), text)
  }
  await put("package.json", '{"type":"module"}')
  await put(
    "docs.config.ts",
    'import { defineConfig } from "@docs-sdk-dev/site/config"\nexport default defineConfig({ site: { title: "Ask" } })\n',
  )
  await put(
    "content/pages/guide/keys.md",
    "# Signing keys\n\n## Rotate a key\n\nRun `vault rotate` to rotate the signing key. The old key stays valid for a day.\n",
  )
  await put("content/pages/guide/install.md", "# Install\n\nInstall the CLI with npm.\n")
  const { inventoryRevision } = await buildSite(root)
  docs = await openDocs({
    revision: inventoryRevision,
    host: {
      readBytes: (path) => readFile(join(root, "dist/site", path)),
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    },
  })
})

test.after(async () => {
  if (directory) await rm(directory, { recursive: true, force: true })
})

const post = (body: unknown) =>
  new Request("http://localhost/api/ask", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  })

test("createAskHandler answers from the sections that match the question and cites them", async () => {
  const calls: AskInput[] = []
  const handle = createAskHandler({
    docs,
    limit: 2,
    answer(input) {
      calls.push(input)
      return "Run vault rotate."
    },
  })
  const response = await handle(post({ question: "How do I rotate the signing key?" }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get("cache-control"), "no-store")
  const body = (await response.json()) as { answer: string; sources: { route: string }[] }
  assert.equal(body.answer, "Run vault rotate.")
  assert.ok(body.sources.length >= 1 && body.sources.length <= 2)
  assert.match(body.sources[0]!.route, /^\/guide\/keys\//)
  assert.equal(calls.length, 1)
  assert.equal(calls[0]!.question, "How do I rotate the signing key?")
  assert.match(calls[0]!.sources[0]!.markdown, /vault rotate/)
  assert.ok(!("markdown" in body.sources[0]!), "the response cites sources without their text")
})

test("createAskHandler rejects malformed requests before calling the model", async () => {
  let called = 0
  const handle = createAskHandler({
    docs,
    maxQuestionLength: 20,
    answer() {
      called++
      return ""
    },
  })
  const get = await handle(new Request("http://localhost/api/ask"))
  assert.equal(get.status, 405)
  assert.equal(get.headers.get("allow"), "POST")
  assert.equal((await handle(post("{"))).status, 400)
  assert.equal((await handle(post({ question: "  " }))).status, 400)
  assert.equal((await handle(post({ question: "x".repeat(21) }))).status, 400)
  assert.equal((await handle(post({ question: "Install?", context: ["en"] }))).status, 400)
  assert.equal((await handle(post({ question: "Install?", context: { locale: 1 } }))).status, 400)
  assert.equal(called, 0)
})

test("createAskHandler reports a failed answer without exposing the error", async (t) => {
  t.mock.method(console, "error", () => {})
  const answer = t.mock.fn(() => {
    throw new Error("secret provider detail")
  })
  const handle = createAskHandler({
    docs,
    answer,
  })
  const response = await handle(post({ question: "Install?" }))
  assert.equal(response.status, 502)
  assert.equal(answer.mock.callCount(), 1)
  assert.doesNotMatch(await response.text(), /secret provider detail/)
})
