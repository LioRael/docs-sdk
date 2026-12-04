import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import worker from "../examples/react/src/worker.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"

test("the Worker reuses verified metadata only for the same bucket, prefix and pin", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/worker-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/help"), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    "export const collections = () => ({})\nexport default { collections: Object.values(collections()) }\n",
  )
  async function publish(body: string) {
    await writeFile(resolve(root, "content/pages/help/guide.md"), "# Visitor guide\n\n" + body)
    await buildSite(root)
    const directory = await realpath(resolve(root, "dist/site"))
    return { directory, pin: digest(await readFile(resolve(directory, "artifacts.json"))) }
  }
  const first = await publish("First edition.")
  const second = await publish("Second edition.")
  const directories: Record<string, string> = {
    one: first.directory,
    two: second.directory,
    mirror: first.directory,
  }
  const reads: string[] = []
  let brokenManifest = false,
    brokenPage = false
  const bucket = {
    async get(key: string) {
      reads.push(key)
      const [prefix, ...parts] = key.split("/")
      const file = parts.join("/")
      const bytes =
        (brokenManifest && file === "manifest.json") || (brokenPage && file.endsWith(".md"))
          ? Buffer.from("incomplete")
          : await readFile(resolve(directories[prefix!]!, file))
      return { arrayBuffer: async () => Uint8Array.from(bytes).buffer }
    },
  }
  const env = {
    PUBLICATION: bucket,
    INVENTORY_SHA256: first.pin,
    PUBLICATION_PREFIX: "one/",
    ASSETS: {
      async fetch() {
        return new Response("Application asset")
      },
    },
  }
  const url = "https://portal.example/help/guide/"
  const get = () => worker.fetch(new Request(url), env)
  const head = () => worker.fetch(new Request(url, { method: "HEAD" }), env)
  assert.match(await (await get()).text(), /First edition/)
  assert.deepEqual(reads.slice(0, 2), ["one/artifacts.json", "one/manifest.json"])
  reads.length = 0
  assert.equal((await head()).status, 200)
  assert.equal(reads.length, 0)
  brokenPage = true
  await assert.rejects(get(), { code: "DOCS_ARTIFACT_INTEGRITY" })
  brokenPage = false
  assert.match(await (await get()).text(), /First edition/)
  assert.ok(reads.every((key) => key.endsWith(".md")))

  env.PUBLICATION_PREFIX = "two"
  await assert.rejects(head(), { code: "DOCS_ARTIFACT_INTEGRITY" })
  env.INVENTORY_SHA256 = second.pin
  brokenManifest = true
  await assert.rejects(head(), { code: "DOCS_ARTIFACT_INTEGRITY" })
  brokenManifest = false
  assert.match(await (await get()).text(), /Second edition/)
  env.PUBLICATION_PREFIX = "mirror"
  env.INVENTORY_SHA256 = first.pin
  assert.match(await (await get()).text(), /First edition/)
  reads.length = 0
  env.PUBLICATION_PREFIX = "one"
  await head()
  assert.deepEqual(reads, ["one/artifacts.json", "one/manifest.json"])
  reads.length = 0
  env.PUBLICATION = { ...bucket }
  await head()
  assert.deepEqual(reads, ["one/artifacts.json", "one/manifest.json"])
})
