import assert from "node:assert/strict"
import { copyFile, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { capture, digest, loadProject, project } from "../packages/node/src/project.ts"

test("Lenso AlertDialog TypeScript, Storybook and editorial Markdown share source records and independent evidence", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-lenso-enrichment-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "notes"))
  await copyFile(
    "tests/fixtures/lenso-source-composition/alert-dialog.tsx.txt",
    join(root, "alert-dialog.tsx"),
  )
  await copyFile(
    "examples/storybook/content/sources/storybook-index.json",
    join(root, "stories.json"),
  )
  await writeFile(
    join(root, "notes/alert-dialog.md"),
    "# Alert dialog\n\nConfirm the irreversible action.",
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { defineCollection, defineTemplate, enrichSource, files } from "@docs-sdk-dev/core/authoring"
import { storybook } from "@docs-sdk-dev/core/sources"
import { components } from "@docs-sdk-dev/typescript"
const component = components({entry:"alert-dialog.tsx",select:["Default"],id:()=> "alert-dialog"})
const stories = storybook({index:"stories.json"})
const enriched = enrichSource(component, {as:"stories",from:stories,many:true,required:true,foreignKey:story => {
  if (story.title === "Components/Overlays/AlertDialog") return "alert-dialog"
  throw Error("Unmapped story")
}})
const documented = enrichSource(enriched, {as:"guide",from:files("notes/*.md"),required:true})
const template = defineTemplate({id:"reference",source:"docs.config.ts",sections:{
  overview: ({data}) => ({markdown: [data.component.name, ...data.component.props.map(prop=>prop.name), data.guide.body, ...data.stories.map(story=>story.name)].join("\\n\\n")})
}})
export default {collections:[defineCollection({id:"ui",from:documented,template}),defineCollection({id:"examples",from:stories})]}
`,
  )
  async function compile() {
    const snapshot = await capture(root),
      cfg = await loadProject(root, snapshot)
    return { pages: await project(snapshot, cfg).compile(), facts: cfg.entities }
  }
  const initial = await compile()
  const page = initial.pages[0]!
  assert.equal(page.route, "/ui/alert-dialog/")
  const body = page.sections[0]!.artifacts[0]!.markdown
  for (const expected of [
    "withFields",
    "destructive",
    "Confirm the irreversible action.",
    "Default",
    "Statuses",
  ])
    assert.ok(body.includes(expected), expected)
  const story = initial.facts!.find(
    (fact) => fact.id.startsWith("storybook:") && fact.id.endsWith("--default"),
  )!
  assert.ok(page.entities?.some((fact) => fact.id === story.id))
  assert.ok(
    page.provenance.some(
      (origin) => origin.source === "stories.json" && origin.symbol === "stories",
    ),
  )
  assert.ok(
    page.provenance.some(
      (origin) => origin.source === "notes/alert-dialog.md" && origin.symbol === "guide",
    ),
  )
  const stories = JSON.parse(await readFile(join(root, "stories.json"), "utf8"))
  delete stories.entries["components-overlays-alertdialog--statuses"]
  await writeFile(join(root, "stories.json"), JSON.stringify(stories))
  const changed = await compile()
  assert.ok(!changed.pages[0]!.sections[0]!.artifacts[0]!.markdown.includes("Statuses"))
  assert.ok(!changed.facts!.some((fact) => fact.id.endsWith("--statuses")))
  assert.equal(
    changed.pages[0]!.provenance.find((origin) => origin.symbol === "stories")?.revision,
    digest(JSON.stringify(stories)),
  )
})

test("a Reader-only consumer opens named facts collections and resolves a data view with no page links", async (t) => {
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  const { openDocs } = await import("@docs-sdk-dev/reader")
  const { defineView } = await import("@docs-sdk-dev/reader/collection")
  const root = await mkdtemp(join(tmpdir(), "docs-published-source-query-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "content/pages/help"), { recursive: true })
  await writeFile(join(root, "content/pages/help/index.md"), "# Help")
  await copyFile(
    "examples/storybook/content/sources/storybook-index.json",
    join(root, "stories.json"),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { storybook } from "@docs-sdk-dev/core/sources"
const input = storybook({index:"stories.json"})
export default {collections:[
  defineCollection({id:"stories",from:input,where:{type:"story"},sortBy:"name"}),
  defineCollection({id:"empty",from:input,where:{name:"Missing"}})]}
`,
  )
  const build = await buildSite(root)
  const directory = join(root, build.directory)
  const reader = await openDocs({
    revision: build.inventoryRevision,
    host: { sha256: digest, readBytes: (file) => readFile(join(directory, file)) },
  })
  type Story = { name: string; type: string }
  const rows = await reader.collection("stories", (data) => data as Story, { type: "storybook" })
  assert.deepEqual(
    rows.map((row) => row.value.name),
    ["Default", "Statuses"],
  )
  assert.deepEqual(await reader.collection("empty", (data) => data), [])
  await assert.rejects(
    reader.collection("missing", (data) => data),
    { code: "DOCS_QUERY_SOURCE" },
  )
  const view = defineView<Story>({
    id: "browse",
    from: "stories",
    where: { type: "story" },
    groupBy: "type",
    sortBy: "name",
  })
  const result = view.resolve(new Map([["stories", rows]]), { offset: 1, limit: 1 })
  assert.equal(result.selection.total, 2)
  assert.equal(result.selection.items[0]?.value.name, "Statuses")
  assert.deepEqual(
    result.selection.groups.map((g) => g.key),
    ["story"],
  )
  assert.deepEqual(result.navigation, [])
  assert.deepEqual(
    reader.manifest.documents.map((d) => d.title),
    ["Help"],
  )
})

test("local inspection runs the real TypeScript and OpenAPI producers once across multiple public placements", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-source-receipts-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await copyFile(
    "tests/fixtures/lenso-source-composition/alert-dialog.tsx.txt",
    join(root, "component.tsx"),
  )
  await copyFile("apps/playground/content/api/components.openapi.json", join(root, "api.json"))
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { components, componentTemplate } from "@docs-sdk-dev/typescript"
import { openapi, apiTemplate } from "@docs-sdk-dev/openapi"
const ui = components({entry:"*.tsx",select:["Default"]}), api = openapi("api.json")
export default {collections:[
  defineCollection({id:"ui",from:ui,template:componentTemplate()}), defineCollection({id:"all-components",from:ui}),
  defineCollection({id:"reference",from:api,template:apiTemplate()}), defineCollection({id:"all-api",from:api})]}
`,
  )
  const snapshot = await capture(root),
    projectDefinition = await loadProject(root, snapshot, undefined, undefined, false, {
      inspectSources: true,
    })
  const docs = await project(snapshot, projectDefinition).compile()
  assert.equal(docs.length, 4)
  const receipts = projectDefinition.sourceReceipts!()
  assert.equal(receipts.length, 2)
  const ui = receipts.find((item) => item.consumers.includes("ui"))!
  assert.deepEqual(ui.consumers, ["all-components", "ui"])
  assert.deepEqual(ui.globs[0]?.members, ["component.tsx"])
  assert.ok(
    ui.reads.some(
      (input) =>
        input.path === "component.tsx" &&
        input.revision === snapshot.files.get("component.tsx")!.revision,
    ),
  )
  assert.equal(ui.records.length, 1)
  const api = receipts.find((item) => item.consumers.includes("reference"))!
  assert.deepEqual(api.consumers, ["all-api", "reference"])
  assert.deepEqual(
    api.reads.map((input) => input.path),
    ["api.json"],
  )
  assert.equal(api.records.length, 3)
  assert.ok(api.records.every((item) => /^[a-f0-9]{64}$/.test(item.revision)))
})

test("source field pushdown skips unrelated file partitions and matches local Reader filtering", async () => {
  const { sourceSession } = await import("../packages/node/src/source-session.ts")
  const { matchesFields } = await import("@docs-sdk-dev/reader/collection")
  type Row = { category: string; id: string }
  const files: Record<string, Row[]> = {
    "api.json": [{ category: "api", id: "publish" }],
    "ui.json": [{ category: "ui", id: "button" }],
  }
  const read = async (file: string) => ({
    text: JSON.stringify(files[file]),
    revision: digest(JSON.stringify(files[file])),
  })
  const load = async (ctx: import("@docs-sdk-dev/core/authoring").SourceContext) => {
    const paths = ctx.selection?.category ? [ctx.selection.category + ".json"] : ctx.glob("*.json")
    return (
      await Promise.all(
        paths.map(async (path) =>
          (JSON.parse((await ctx.read(path)).text) as Row[]).map((data) => ({
            id: data.id,
            title: data.id,
            data,
            source: path,
          })),
        ),
      )
    ).flat()
  }
  const where = { category: "api" }
  const collection = {
    id: "notes",
    where,
    from: Object.assign(load, { sourceId: "partitioned", acceptsSelection: true }),
  }
  const runtime = sourceSession(read, Object.keys(files), undefined, [collection], true)
  const selected = await runtime.select(collection)
  assert.deepEqual(
    selected.map((record) => record.id),
    Object.values(files)
      .flat()
      .filter((row) => matchesFields(row, where))
      .map((row) => row.id),
  )
  assert.deepEqual(
    runtime.receipts[0]?.reads.map((row) => row.path),
    ["api.json"],
  )
  const all = await runtime.select({ ...collection, where: undefined })
  assert.equal(all.length, 2)
  assert.equal(runtime.receipts.length, 2)
  assert.equal(runtime.receipts[1]?.selectionRevision, undefined)
})

test("installed project sources inspect legacy provider evidence and compose the same extraction through native collections", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-native-provider-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "content"))
  await writeFile(join(root, "content/data.json"), '"portable"')
  await writeFile(
    join(root, "docs.config.ts"),
    `
    import { defineSource, defineCollection } from "@docs-sdk-dev/core/authoring"
    const provider = { id: "symbols", revision: "1", inputs: ["content/data.json"], async collect(read) {
      const file = await read("content/data.json")
      return { entities: [{ id: "symbol:api/hello", type: "symbol", data: JSON.parse(file.text), provenance: [{ source: "content/data.json", revision: file.revision }] }] }
    } }
    const records = defineSource({ id: "summaries", discover(ctx) {
      return ctx.readProvider("symbols").map(fact => ({ id: "hello", source: "content/data.json", data: fact.data }))
    }, extract: row => row.data })
    export default { providers: [provider], sources: [provider], collections: [defineCollection({ id: "docs", from: records })] }
  `,
  )
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot, undefined, undefined, false, {
    inspectSources: true,
  })
  assert.deepEqual(
    definition.providerReceipts?.map((item) => item.id),
    ["symbols"],
  )
  const receipts = definition.sourceReceipts!()
  assert.deepEqual(receipts.map((item) => item.adapter).sort(), ["summaries", "symbols"])
  assert.deepEqual(receipts.find((item) => item.adapter === "summaries")!.providers, ["symbols"])
  assert.equal(
    definition.entities!.find((fact) => fact.id === "record:docs/hello")!.data,
    "portable",
  )
})
