import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import test from "node:test"
import {
  buildSemanticIndex,
  createSemanticIndexBuilder,
  type EntityInput,
} from "@docs-sdk-dev/core"
import { buildSite } from "../packages/cli/src/operations.ts"
import { createDevBuilder } from "../packages/site/src/dev-builder.ts"
import { digest } from "../packages/node/src/project.ts"

test("warm entities and edges match cold through dangling targets, merged evidence, deletions and repair", () => {
  const builder = createSemanticIndexBuilder()
  const input = (name: string, data = name): EntityInput => ({
    id: "symbol:" + name,
    type: "symbol",
    data,
    provenance: [{ source: name }],
  })
  const a = input("a"),
    b = input("b"),
    c = input("c")
  const edge = { source: a.id, type: "references" as const, target: b.id, provenance: a.provenance }
  function compare(entities: EntityInput[], edges: (typeof edge)[] = []) {
    const options = { digest, entities, relations: edges }
    const hot = builder.build([], options),
      cold = buildSemanticIndex([], options)
    assert.deepEqual(JSON.parse(JSON.stringify(hot)), JSON.parse(JSON.stringify(cold)))
    return hot
  }
  compare([a, b, c], [edge])
  compare([a, b, c], [edge])
  assert.deepEqual(builder.stats(), { reused: 3, compiled: 3 })
  assert.equal(compare([a, c], [edge]).diagnostics[0]?.code, "DOCS_RELATION_UNKNOWN")
  assert.equal(compare([a, c]).index.relations.length, 0)
  const extra = { ...a, provenance: [{ source: "other" }] }
  assert.equal(
    compare([a, b, c, extra], [edge]).index.entities[0]?.variants[0]?.provenance.length,
    2,
  )
  assert.equal(compare([a, b, input("a", "conflict")]).diagnostics[0]?.code, "DOCS_ENTITY_CONFLICT")
  compare([a, c])
})

test("one shared reorder reuses the other template and compiled example module, with cold-identical publication and disk recovery", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/semantic-reorder-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await mkdir(join(root, "site"))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "site/example.tsx"),
    "export default function Demo() { return <button>Demo</button> }",
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"

const shared = {id:"shared",source:"docs.config.ts",sections:[
  {id:"props",build:()=>({markdown:"Properties"})},
  {id:"demo",build:()=>({markdown:"Example", example:{id:"demo",source:"site/example.tsx"}})}]}
const other = {id:"other",source:"docs.config.ts",sections:[{id:"body",build:()=>({markdown:"Unrelated"})}]}
export const collections=()=>Object.fromEntries(["one","two","other"].map(id=>[id,({...{
  id,scope:id,template:id==="other"?other:shared,...(id!=="other" && {templateConfig:"content/order.json"}),
  from: defineSource({
    sourceId: id, inputs: [], cache: { version: "1", inputs: "context" },
    load: () => ({ records: [{id:"button",title:"Button",data:{}}] }),
  })}})]))

export default { collections: Object.values(collections()) }
`,
  )
  const order = join(root, "content/order.json")
  await writeFile(order, JSON.stringify({ order: ["props", "demo"] }))
  const builder = createDevBuilder(root)
  const first = (await builder()).event
  assert.ok(first.type === "built", JSON.stringify(first))
  assert.equal(first.compiledExamples, 1)
  await writeFile(order, JSON.stringify({ order: ["demo", "props"] }))
  const second = (await builder()).event
  assert.ok(second.type === "built", JSON.stringify(second))
  assert.deepEqual(second.collections, { reused: 1, compiled: 2 })
  assert.equal(second.compiledExamples, 0)
  assert.equal(second.webCache, "hit")
  assert.ok(second.entities!.reused > 0 && second.entities!.compiled > 0)
  const path = join(root, "dist/site/artifacts.json")
  const hot = await readFile(path)
  const markdown = await readFile(join(root, "dist/site/content/one/button/index.md"), "utf8")
  assert.ok(markdown.indexOf("Example") < markdown.indexOf("Properties"))
  const firstDisk = await buildSite(root)
  assert.equal(firstDisk.inventoryRevision, digest(hot))
  assert.ok(firstDisk.entityIndex!.compiled > 0)
  assert.deepEqual(await readFile(path), hot)
  const secondDisk = await buildSite(root)
  assert.equal(secondDisk.inventoryRevision, firstDisk.inventoryRevision)
  assert.equal(secondDisk.entityIndex!.compiled, 0)
  assert.equal(secondDisk.entityIndex!.reused, firstDisk.entityIndex!.compiled)
  await writeFile(join(root, ".docs-sdk/cache/semantic-entities/v1.json"), "truncated")
  assert.equal((await buildSite(root)).entityIndex!.compiled, firstDisk.entityIndex!.compiled)
  assert.deepEqual(await readFile(path), hot)
})
