import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { openPinnedReader } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createFetchServer } from "../examples/react/src/node-server.ts"
import { createPrivateKnowledgeHandler } from "../examples/react/src/private-knowledge.ts"

test("authorization selects a complete private publication before ranked search and semantic trace", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/private-knowledge-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function build(audience: string, word: string) {
    const folder = join(root, audience)
    const pages = join(folder, "content/pages/help")
    await mkdir(pages, { recursive: true })
    await writeFile(join(folder, "package.json"), '{"type":"module"}')
    const source = "content/" + word + ".json"
    await writeFile(join(folder, source), JSON.stringify({ code: word }))
    await writeFile(
      join(folder, "docs.config.ts"),
      `import { defineSource } from "@docs-sdk-dev/core/sources"
export const collections = () => ({})
      export const sources = [defineSource({ sourceId: "dispatch", implementationRevision: "1", inputs: [${JSON.stringify(source)}], cache: { version: "1", inputs: "context" }, async load({ read }) {
        const source = ${JSON.stringify(source)}, file = await read(source)
        const provenance = [{ source, revision: file.revision }]
        return { facts: [{ id: "api:dispatch", type: "api", data: JSON.parse(file.text), provenance }],
          relations: [{ source: "section:help/guide#body", type: "derivedFrom", target: "api:dispatch", provenance }] }
      } })]
export default { collections: Object.values(collections()), sources }
`,
    )
    await writeFile(
      join(pages, "guide.md"),
      `# Dispatch guide\n\nUse the ${word} code for dispatch.\n`,
    )
    const { inventoryRevision } = await buildSite(folder)
    return openPinnedReader(inventoryRevision, {
      readBytes: (path) => readFile(join(folder, "dist/site", path)),
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    })
  }
  const garden = await build("garden", "juniper")
  const harbor = await build("harbor", "pelican")
  const sessions = new Map([
    ["first", garden],
    ["second", harbor],
  ])
  const handler = createPrivateKnowledgeHandler(
    async (request) => sessions.get(request.headers.get("Authorization") ?? "") ?? null,
  )
  const server = createFetchServer("https://help.example", handler)
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  t.after(() => new Promise<void>((done) => server.close(() => done())))
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const get = (token: string, path: string) =>
    fetch(`http://127.0.0.1:${address.port}${path}`, { headers: { Authorization: token } })
  for (const [token, own, other] of [
    ["first", "juniper", "pelican"],
    ["second", "pelican", "juniper"],
  ] as const) {
    const hit = await get(token, "/search?q=dispatch")
    assert.equal(hit.headers.get("Cache-Control"), "private, no-store")
    assert.match((await hit.json()).results[0].snippet, new RegExp(own))
    assert.deepEqual((await (await get(token, "/search?q=" + other)).json()).results, [])
    const trace = await (await get(token, "/trace?id=section:help/guide%23body")).text()
    assert.match(trace, new RegExp(own))
    assert.doesNotMatch(trace, new RegExp(other))
    assert.equal((await get(token, "/search.json")).status, 404)
  }
  sessions.set("first", harbor)
  assert.deepEqual((await (await get("first", "/search?q=juniper")).json()).results, [])
  sessions.delete("first")
  assert.equal((await get("first", "/trace?id=section:help/guide%23body")).status, 403)
})
