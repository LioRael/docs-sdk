import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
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
})

test("publication reads keep their context and reject changed bytes", async t => {
  const root = await mkdtemp(join(tmpdir(), "docs-open-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/start.md"), "# Start\n\nHello from the guide.")
  await writeFile(join(root, "package.json"), '{"name":"guide","version":"1.0.0"}')
  await writeFile(join(root, "content/documentation.module.ts"), 'export default { exports: { start: { scope: "guide", id: "start" } } }')
  const release = await publishDocumentation({ root, output: join(root, "dist") })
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
    id: "topic", sections: [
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
    assert.match(page.sections[0].artifacts[0].markdown, /Shared summary/)
    if (page.identity.id !== "json") assert.match(page.sections[1].artifacts[0].markdown, /My body/)
  }
})
