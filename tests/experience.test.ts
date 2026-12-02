import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { execFileSync } from "node:child_process"
import { join, resolve } from "node:path"
import { tmpdir } from "node:os"
import test from "node:test"
import { defineCollection, doc, extendTemplate } from "@docs-sdk-dev/core/authoring"
import { componentTemplate, components } from "@docs-sdk-dev/typescript"
import { buildSemanticIndex, checkContracts, createSemanticReader } from "@docs-sdk-dev/core"
import { openDocs } from "@docs-sdk-dev/reader"
import { capture, digest, loadProject, project } from "../packages/cli/src/project.ts"
import { loadConfig } from "../packages/cli/src/load-config.ts"
import { publishDocumentation } from "@docs-sdk-dev/cli/dependency"

test("discovered component collection follows barrel edits and exact-edition authored replacements", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-components-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/components"), { recursive: true })
  await writeFile(join(root, "view.tsx"), 'throw Error("must never execute"); export function Button(p: {label: string}) { return <button>{p.label}</button> }; export const Widget = () => 42')
  const barrel = join(root, "index.ts")
  await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { paths: { "@view": ["./view.tsx"] } } }))
  await writeFile(barrel, 'export { Button, Widget } from "@view"')
  const template = extendTemplate(componentTemplate(), { source: "index.ts", order: ["props"], sections: [] })
  const config = await loadConfig({ collections: [defineCollection({ id: "components", from: components({ entry: "index.ts" }), template })] },
    undefined, [], async () => { throw Error() }, {})
  const compile = async () => project(await capture(root), config).compile()
  const [button] = await compile()
  assert.deepEqual(button.sections.map(s => s.id), ["props", "source"])
  assert.match(button.sections[0].artifacts[0].markdown, /label/)
  const authored = join(root, "content/pages/components/button.md")
  await writeFile(authored, "# My Button\n\nHandwritten instructions.")
  const [override] = await compile()
  assert.equal(override.title, "My Button")
  assert.deepEqual(override.references, [{ object: "component:components/button" }])
  const { index } = buildSemanticIndex([override], { digest })
  assert.equal(checkContracts(index, createSemanticReader(index)).status, "pass")
  assert.ok(override.entities?.some(e => e.id === "component:components/button"))
  await rm(authored)
  assert.deepEqual(await compile(), [button])
  const json = join(root, "content/pages/components/button.doc.json")
  await writeFile(json, JSON.stringify({ schemaVersion: 2, kind: "document", title: "Native Button",
    blocks: [{ blockId: "intro", type: "markdown", value: "A native description." },
      { blockId: "binding", type: "reference", target: "prop:components/button#label", select: "type" }] }))
  const [native] = await compile()
  assert.equal(native.title, "Native Button")
  assert.match(native.sections[0].artifacts[0].markdown, /A native description/)
  assert.ok(native.entities?.some(e => e.id === "component:components/button"))
  await rm(json)
  await writeFile(barrel, 'export { Button as Action } from "./view"')
  assert.deepEqual((await compile()).map(d => d.identity.id), ["action"])
  await writeFile(join(root, "extra.ts"), 'export { Button as Action, Widget } from "./view"')
  const multi = await loadConfig({ collections: [defineCollection({ id: "public",
    from: components({ entry: ["index.ts", "extra.ts"], filter: item => item.name !== "Widget",
      map: item => ({ id: "stable-action", title: item.name + " control" }) }), template: componentTemplate() })] },
    undefined, [], async () => { throw Error() }, {})
  const pages = await project(await capture(root), multi).compile()
  assert.deepEqual(pages.map(({ identity, title }) => [identity.id, title]), [["stable-action", "Action control"]])
})

test("publication reads keep their context and reject changed bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-open-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/start.md"), "# Start\n\nHello from the guide.")
  await writeFile(join(root, "package.json"), '{"name":"guide","version":"1.0.0"}')
  await writeFile(join(root, "content/documentation.module.ts"), 'export default { exports: { start: { scope: "guide", id: "start" } } }')
  const release = await publishDocumentation({ root, output: join(root, "dist") })
  const declarations = execFileSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "typegen", release.directory, "--pin", release.inventoryRevision], { encoding: "utf8" })
  await writeFile(join(root, "refs.d.ts"), declarations)
  await writeFile(join(root, "host.ts"), `
    import type { DocumentId, SectionId, PublicExport, InventoryRevision } from "./refs"
    const page = "guide/start" satisfies DocumentId
    const exported = "start" satisfies PublicExport
    const pin = "${release.inventoryRevision}" satisfies InventoryRevision
    // @ts-expect-error Unknown document
    const missing = "guide/missing" satisfies DocumentId
    // @ts-expect-error Unknown section of an existing document
    const unknown = "missing" satisfies SectionId<typeof page>
    // @ts-expect-error Unknown export name
    const internal = "internal" satisfies PublicExport
  `)
  execFileSync(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "--ignoreConfig", "--noEmit", "--skipLibCheck", join(root, "host.ts")])
  const docs = await openDocs({ revision: release.inventoryRevision, host: {
    sha256: digest, readBytes: file => readFile(join(release.directory, file)),
  } })
  const [start, missing] = await docs.withContext({ locale: "fr" }).compose([doc("guide/start"), "guide/missing"])
  assert.equal(start.status, "exact")
  assert.match(start.value.markdown, /Hello/)
  assert.equal(missing.status, "missing")
  assert.equal((await docs.read("guide/start", { section: "unknown" })).status, "missing")
  await writeFile(join(release.directory, "content/guide/start/index.md"), "new bytes")
  await assert.rejects(docs.read("guide/start"), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

test("project templates bind Markdown, MDX and JSON without a collection", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-page-template-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/templates"), { recursive: true })
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/templates/topic.template.ts"), `export default {
    id: "topic",
    schema: { "~standard": { version: 1, vendor: "fixture", validate(data) {
      return typeof data?.summary === "string" ? { value: { ...data, summary: data.summary.toUpperCase() } }
        : { issues: [{ path: ["summary"], message: "Expected a summary." }] }
    } } },
    sections: [
      { id: "summary", build: ({ data }) => ({ markdown: data.summary }) },
      { id: "body", build: () => null }
    ]
  }`)
  for (const extension of ["md", "mdx"]) await writeFile(join(root, "content/pages/guide", extension + "." + extension),
    "---\ntitle: Topic\ntemplate: topic\ndata: { summary: Shared summary }\n---\nMy body.")
  await writeFile(join(root, "content/pages/guide/json.doc.json"), JSON.stringify({
    kind: "template", template: "topic", title: "Topic", data: { summary: "Shared summary" },
  }))
  const snapshot = await capture(root)
  const pages = await project(snapshot, await loadProject(root, snapshot)).compile()
  assert.equal(pages.length, 3)
  for (const page of pages) {
    assert.equal(page.template?.id, "topic")
    assert.match(page.sections[0].artifacts[0].markdown, /SHARED SUMMARY/)
    if (page.identity.id !== "json") assert.match(page.sections[1].artifacts[0].markdown, /My body/)
  }
  await writeFile(join(root, "content/pages/guide/json.doc.json"), JSON.stringify({
    kind: "template", template: "topic", title: "Missing summary", data: {},
  }))
  const invalid = await capture(root)
  await assert.rejects(project(invalid, await loadProject(root, invalid)).compile(),
    { code: "DOCS_TEMPLATE_INVALID_CONFIG", location: { source: "content/pages/guide/json.doc.json", field: "data.summary" } })
})

test("Markdown posts and custom discovery observe the same captured membership and bytes", async t => {
  const { files, defineSource, postTemplate } = await import("@docs-sdk-dev/core/authoring")
  const root = await mkdtemp(join(tmpdir(), "docs-discovery-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "posts/drafts"), { recursive: true })
  await writeFile(join(root, "posts/first.md"), "# First\n\nPublished post.")
  await writeFile(join(root, "posts/drafts/hidden.md"), "# Draft\n")
  const flags = defineSource({
    id: "flags",
    discover: ctx => ctx.glob("*.flag").map(source => ({ id: source.split(".")[0]!, source })),
    async extract(seed, ctx) {
      const file = await ctx.read(seed.source)
      assert.equal((await ctx.stat(seed.source))?.revision, file.revision)
      return { body: file.text }
    },
  })
  const config = await loadConfig({ collections: [
    defineCollection({ id: "blog", from: files("posts/**/*.md", { exclude: ["posts/drafts/**"] }), template: postTemplate() }),
    defineCollection({ id: "flags", from: flags, template: postTemplate() }),
  ] }, undefined, [], async () => { throw Error() }, {})
  const compile = async () => project(await capture(root), config).compile()
  assert.deepEqual((await compile()).map(page => page.title), ["First"])
  await writeFile(join(root, "verbose.flag"), "Print details.")
  const withFlag = await compile()
  assert.deepEqual(withFlag.map(page => page.title), ["First", "verbose"])
  assert.match(withFlag[1]!.sections[0]!.artifacts[0]!.markdown, /Print details/)
  await rm(join(root, "verbose.flag"))
  assert.equal((await compile()).length, 1)
})

test("an OpenAPI source and template compile through automatic collection discovery", async t => {
  const { apiTemplate, openapi } = await import("@docs-sdk-dev/openapi")
  const root = await mkdtemp(join(tmpdir(), "docs-spec-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "api.json"), JSON.stringify({ openapi: "3.0.3", info: { title: "Notes", version: "1" },
    paths: { "/notes": { get: { operationId: "listNotes", responses: { "200": { description: "All notes" } } } } } }))
  const config = await loadConfig({}, undefined, ["content/collections/api.collection.ts"], async () => ({
    default: defineCollection({ id: "api", from: openapi("api.json"), template: apiTemplate() }),
  }), {})
  const [page] = await project(await capture(root), config).compile()
  assert.equal(page!.identity.id, "list-notes")
  assert.match(page!.sections.find(section => section.id === "responses")!.artifacts[0]!.markdown, /All notes/)
  assert.ok(page!.entities?.some(entity => entity.id === "api:api/listNotes"))
})

test("named template parts and explicit inheritance preserve definition lineage", async t => {
  const { defineTemplate } = await import("@docs-sdk-dev/core/authoring")
  const root = await mkdtemp(join(tmpdir(), "docs-inheritance-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "base.ts"), "first definition")
  await writeFile(join(root, "topic.ts"), "topic definition")
  const base = defineTemplate<string>({ id: "base", source: "base.ts", sections: {
    overview: ({ data }) => ({ markdown: data }), details: () => ({ markdown: "Original" }),
  } })
  const template = defineTemplate({ id: "topic", source: "topic.ts", extends: base, order: ["details", "overview"],
    sections: { details: () => ({ markdown: "Custom details" }) } })
  const config = await loadConfig({ collections: [defineCollection({ id: "guide", template,
    from: () => [{ id: "start", title: "Start", data: "Welcome", source: "topic.ts" }] })] }, undefined, [], async () => { throw Error() }, {})
  const compile = async () => (await project(await capture(root), config).compile())[0]!
  const page = await compile()
  assert.deepEqual(page.sections.map(section => section.id), ["details", "overview"])
  assert.ok(page.provenance.some(item => item.source === "base.ts" && item.layer === "template"))
  await writeFile(join(root, "base.ts"), "second definition")
  assert.notEqual((await compile()).template?.revision, page.template?.revision)
  assert.throws(() => defineTemplate({ ...base, extends: template }), /inheritance repeats/)
})
