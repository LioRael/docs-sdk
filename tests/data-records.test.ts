import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { openDocs } from "@docs-sdk-dev/reader"
import { dataRecords } from "@docs-sdk-dev/core/sources"
import { schema } from "@docs-sdk-dev/core"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"

test("public authoring entries publish CSV, YAML, JSON, and JSDoc-backed JavaScript exports for an independent Reader", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-records-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "src"))
  const rows = [{ id: "paris", title: "Paris, France", notes: 'Visit "Paris"\nby train' }]
  await Promise.all(
    Object.entries({
      "cities.json": JSON.stringify(rows),
      "cities.yaml":
        '- id: paris\n  title: Paris, France\n  notes: |-\n    Visit "Paris"\n    by train\n',
      "cities.csv": 'id,title,notes\r\nparis,"Paris, France","Visit ""Paris""\nby train"\r\n',
      "src/main.js": 'export { label } from "./label.js"\n',
      "src/label.js":
        "/** Build a city label.\n * @param {string} city - A name.\n * @returns {string} A label.\n */\nexport function label(city) { return city }",
      "docs.config.ts": `import {schema} from "@docs-sdk-dev/core"
import {defineCollection} from "@docs-sdk-dev/core/authoring"
import {dataRecords} from "@docs-sdk-dev/core/sources"
import {sdkReference} from "@docs-sdk-dev/typescript"
export default {extensions:[{extension:sdkReference({entry:"src/main.js"}), mode:"defaults"}], collections:["csv","yaml","json"].map(format=>
  defineCollection({id:format,from:dataRecords({source:"cities."+format},schema.object({id:schema.string(),title:schema.string(),notes:schema.string()}))}))}`,
    }).map(([file, text]) => writeFile(join(root, file), text)),
  )
  const result = await buildSite(root)
  const out = join(root, result.directory)
  const reader = await openDocs({
    revision: result.inventoryRevision,
    host: { sha256: digest, readBytes: (path) => readFile(join(out, path)) },
  })
  for (const format of ["csv", "yaml", "json"]) {
    const values = await reader.collection(format, (data) => data)
    assert.deepEqual(
      values.map((item) => item.value),
      rows,
    )
  }
  const doc = await readFile(join(out, "content/sdk/label/index.md"), "utf8")
  assert.match(doc, /Build a city label/)
  assert.match(doc, /label\(city: string\): string/)
})

test("tabular adapters locate duplicate identities, malformed rows and record schema failures", async () => {
  async function run(source: string, text: string) {
    return dataRecords(
      { source, id: "slug" },
      schema.object({ slug: schema.string(), count: schema.number() }),
    ).load({
      scope: "rows",
      files: [source],
      glob: () => [source],
      stat: async () => undefined,
      read: async () => ({ text, revision: digest(text) }),
    })
  }
  for (const [source, text] of [
    ["a.csv", "slug,count,count\na,1,1"],
    ["a.csv", 'slug,count\na,"unclosed'],
    ["a.csv", "slug,count\na,1"],
    ["cycle.yaml", "- &row {slug: a, loop: *row}"],
    ["a.yml", "- slug: a\n  count: 1\n- slug: a\n  count: 2"],
    ["a.json", '[{"slug":"a","count":"bad"}]'],
  ])
    await assert.rejects(
      run(source!, text!),
      (error: { code: string; location?: { source?: string } }) =>
        error.code === "DOCS_SOURCE_INVALID" && error.location?.source === source,
    )
})
