import assert from "node:assert/strict"
import { mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test, { type TestContext } from "node:test"
import { documentMarkdown } from "@docs-sdk-dev/core"
import {
  capture,
  createPageAssemblyCache,
  loadProject,
  project,
} from "../packages/node/src/project.js"

async function workspace(t: TestContext) {
  const fixtures = resolve(".docs-sdk")
  await mkdir(fixtures, { recursive: true })
  const root = await mkdtemp(join(fixtures, "semantic-conventions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  return {
    root,
    async put(file: string, text: string) {
      const path = join(root, file)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, text)
    },
    async compile(cache?: ReturnType<typeof createPageAssemblyCache>) {
      const snapshot = await capture(root)
      return project(
        snapshot,
        await loadProject(root, snapshot),
        undefined,
        undefined,
        cache,
      ).compile()
    },
  }
}

test("a colocated document view queries canonical routes and projects only public documents", async (t) => {
  const { put, compile, root } = await workspace(t)
  await put(
    "docs.config.ts",
    `
import { defineAccess } from "@docs-sdk-dev/core/access"
export default {
  access: defineAccess({ context: () => ({}), policies: { member: () => false } }),
  urls: { editions: "values" },
}
`,
  )
  await put(
    "content/pages/guide/examples/catalog.collection.ts",
    `
import { defineCollection, query } from "@docs-sdk-dev/core/authoring"
export default defineCollection({
  from: query.documents({ scope: "guide", recursive: true }),
  sortBy: "title",
})
`,
  )
  await put(
    "content/pages/guide/examples/catalog.view.ts",
    `
import { defineView } from "@docs-sdk-dev/core/authoring"
import collection from "./catalog.collection.ts"
export default defineView({
  id: "catalog",
  route: "/catalog/",
  from: collection,
  label: ({ title, description }) => [title, description].filter(Boolean).join(" — "),
})
`,
  )
  await put(
    "content/pages/guide/examples/start.md",
    "---\nslug: begin\ndescription: Visible introduction\n---\n# Start",
  )
  await put(
    "content/pages/guide/examples/private.md",
    "---\naccess: member\ndescription: Private description\n---\n# Private title",
  )
  const cache = createPageAssemblyCache()
  async function catalog() {
    const clean = await compile()
    const incremental = await compile(cache)
    const find = (documents: typeof clean) =>
      documentMarkdown(documents.find((d) => d.route === "/catalog/")!)
    assert.equal(find(clean), find(incremental))
    return find(incremental)
  }
  const first = await catalog()
  assert.match(first, /\[Start — Visible introduction\]\(\/guide\/examples\/begin\/\)/)
  assert.doesNotMatch(first, /private/i)
  await put("content/pages/guide/examples/another.md", "# Added")
  assert.match(await catalog(), /Added/)
  await rename(
    join(root, "content/pages/guide/examples/another.md"),
    join(root, "content/pages/guide/examples/moved.md"),
  )
  assert.match(await catalog(), /\/moved\//)
  await rm(join(root, "content/pages/guide/examples/moved.md"))
  assert.doesNotMatch(await catalog(), /Added/)
})

test("one template selects captured data by dimension and falls back or rejects a conflict", async (t) => {
  const { put, compile, root } = await workspace(t)
  await put(
    "content/pages/guide/example.template.ts",
    `
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { schema } from "@docs-sdk-dev/core"
export default defineTemplate({
  id: "example",
  schema: schema.object({ heading: schema.string(), body: schema.string() }),
  sections: { details: { title: ({ data }) => data.heading, content: ({ data }) => data.body } },
})
`,
  )
  await put(
    "content/pages/guide/example.data.json",
    '{"heading":"Base heading","body":"Base body"}',
  )
  await put(
    "content/pages/guide/@locale=fr/example.data.json",
    '{"heading":"Titre","body":"Texte"}',
  )
  const regional = "content/pages/guide/@locale=fr/@platform=web/example.data.json"
  await put(regional, '{"heading":"Titre Web","body":"Texte Web"}')
  await put(
    "content/pages/guide/@locale=fr/@platform=web/start.md",
    "---\ntemplate: example\n---\n# Start",
  )
  async function render() {
    const [document] = await compile()
    assert.ok(document)
    return document
  }
  const selected = await render()
  assert.match(documentMarkdown(selected), /## Titre Web/)
  assert.ok(selected.provenance.some(({ source, revision }) => source === regional && revision))
  await rm(join(root, regional))
  assert.match(documentMarkdown(await render()), /## Titre/)
  await put(regional, '{"heading":1,"body":"Texte"}')
  await assert.rejects(render, { code: "DOCS_TEMPLATE_INVALID_CONFIG" })
  await put(regional, '{"heading":"Titre Web","body":"Texte Web"}')
  await put(
    "content/pages/guide/@platform=web/@locale=fr/example.data.json",
    '{"heading":"Collision","body":"Texte"}',
  )
  await assert.rejects(render, { code: "DOCS_DATA_CONFLICT" })
})

test("convention examples discover implementations without a registration file", async (t) => {
  const { put, compile } = await workspace(t)
  await put(
    "content/examples/demo.solid.tsx",
    "export default function Demo() { return <span>Solid</span> }",
  )
  await put(
    "content/examples/demo.react.tsx",
    "export default function Demo() { return <span>React</span> }",
  )
  await put("content/index.mdx", '# Demo\n\n<Example ref="demo" />')
  const [document] = await compile()
  assert.ok(document)
  const projected = document.sections.flatMap(({ artifacts }) =>
    artifacts.flatMap(({ example, embeddedExamples }) => [
      ...(example ? [example] : []),
      ...(embeddedExamples ?? []),
    ]),
  )
  assert.deepEqual(
    projected.find(({ id }) => id === "demo")?.variants?.map(({ context }) => context.framework),
    ["react", "solid"],
  )
})
