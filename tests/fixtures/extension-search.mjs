// Independent glossary service. Only its host knows the index format and its exact-alias ranking.
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { openDocs } from "@docs-sdk-dev/reader"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"

const [directory, revision, indexPath] = process.argv.slice(2)
const reader = await openDocs({
  revision,
  host: {
    readBytes: (path) => readFile(join(directory, path)),
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
  },
})
const pages = reader.manifest.documents.filter((page) => page.identity.id === "native" || page.identity.id === "mdx")
await writeFile(
  indexPath,
  JSON.stringify({
    revision,
    amber: pages.map((page) => ({
      document: page.key,
      route: page.route,
      title: page.title,
      context: page.identity.dimensions,
      section: page.sections[0].id,
      sources: [],
      snippet: page.title,
      score: page.identity.id === "native" ? 10 : 1,
    })),
  }),
)
const recorded = JSON.parse(await readFile(indexPath, "utf8"))
assert.equal(recorded.revision, revision)
const runtime = createDocsRuntime({
  reader: {
    ...reader,
    readText() {
      throw Error("The glossary uses its own index.")
    },
  },
  async search(query, options) {
    if (query === "pending")
      await new Promise((_, reject) => {
        options.signal.addEventListener("abort", () => reject(options.signal.reason), { once: true })
      })
    return [...(recorded[query] ?? [])].sort((a, b) => b.score - a.score).slice(0, options?.limit ?? 20)
  },
})
const controller = new AbortController()
const pending = runtime.search("pending", { signal: controller.signal })
controller.abort()
await assert.rejects(pending, { name: "AbortError" })
assert.deepEqual(
  (await runtime.search("amber", { limit: 1 })).map((hit) => hit.route),
  ["/guide/native/"],
)
