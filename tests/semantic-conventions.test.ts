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
import { query, type DocumentCollection } from "@docs-sdk-dev/core/authoring"
export default {
  from: query.documents({ scope: "guide", recursive: true }),
  sortBy: "title",
} satisfies DocumentCollection
`,
  )
  await put(
    "content/pages/guide/examples/catalog.view.ts",
    `
import { defineDocumentView } from "@docs-sdk-dev/core/authoring"
import collection from "./catalog.collection.ts"
export default defineDocumentView({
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

test("scoped field overlays compose, preserve provenance and pin each upstream field", async (t) => {
  const { put, compile, root } = await workspace(t)
  const template = "content/pages/guide/status.template.ts"
  const base = "content/pages/guide/status.data.json"
  const locale = "content/@locale=fr/pages/guide/status.data.json"
  const platform = "content/pages/guide/@platform=web/status.data.json"
  const combined = "content/pages/guide/@locale=fr/@platform=web/status.data.json"
  await put(
    template,
    `
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { schema } from "@docs-sdk-dev/core"
export default defineTemplate({
  id: "status",
  schema: schema.object({ title: schema.string(), body: schema.string(), detail: schema.string() }),
  sections: { details: ({ data }) => [data.title, data.body, data.detail].join(" / ") },
})`,
  )
  const overlay = (...edits: { path: string[]; from?: unknown; value: unknown }[]) =>
    JSON.stringify({ $overlay: edits })
  const original = { title: "Upstream", body: "Original", detail: "First" }
  const writeBase = (update: Partial<typeof original> = {}) =>
    put(base, JSON.stringify({ ...original, ...update }))
  await writeBase()
  await put(locale, overlay({ path: ["title"], from: "Upstream", value: "Titre" }))
  await put(platform, overlay({ path: ["body"], value: "Web" }))
  await put(
    "content/pages/guide/@locale=fr/@platform=web/status.md",
    "---\ntemplate: status\n---\n# Status",
  )
  const cache = createPageAssemblyCache()
  async function text() {
    const [clean] = await compile()
    const [warm] = await compile(cache)
    assert.ok(clean && warm)
    assert.deepEqual(clean, warm)
    return {
      markdown: documentMarkdown(warm),
      sources: warm.provenance.map(({ source }) => source),
    }
  }
  const result = await text()
  assert.match(result.markdown, /Titre \/ Web \/ First/)
  for (const file of [base, locale, platform]) assert.ok(result.sources.includes(file), file)
  await writeBase({ detail: "Second" })
  assert.match((await text()).markdown, /Titre \/ Web \/ Second/)
  await writeBase({ title: "Changed" })
  await assert.rejects(text, {
    code: "DOCS_OVERLAY_STALE",
    location: { source: locale, field: "title" },
  })
  await writeBase()
  await put(platform, overlay({ path: ["title"], value: "On the web" }))
  await assert.rejects(text, { code: "DOCS_DATA_CONFLICT" })
  await put(combined, overlay({ path: ["title"], value: "Web français" }))
  assert.match((await text()).markdown, /Web français \/ Original/)
  await put(combined, overlay({ path: ["missing"], value: "Unknown" }))
  await rm(join(root, platform))
  await assert.rejects(text, { code: "DOCS_DATA_INVALID", message: /Unknown overlay field/ })
  await put(combined, overlay({ path: ["body"], value: 42 }))
  await assert.rejects(text, { code: "DOCS_TEMPLATE_INVALID_CONFIG" })
})

test("example Markdown overlays publish a locale variant from the same captured implementation", async (t) => {
  const { put, compile } = await workspace(t)
  await put(
    "content/examples/demo.solid.tsx",
    "export default function Demo() { return <span>Example</span> }",
  )
  await put(
    "content/examples/@locale=fr/examples.data.json",
    JSON.stringify({
      $overlay: [{ path: ["markdown", "demo"], from: "demo", value: "Exemple en français" }],
    }),
  )
  await put("content/@framework=solid/demo.mdx", '# Example\n\n<Example ref="demo" />')
  await put("content/@locale=fr/@framework=solid/demo.mdx", '# Exemple\n\n<Example ref="demo" />')
  const documents = await compile()
  const french = documents.find((document) => document.identity.dimensions.locale === "fr")
  assert.ok(french)
  assert.match(documentMarkdown(french), /Exemple en français/)
  const english = documents.find((document) => document.identity.dimensions.locale !== "fr")
  assert.ok(english)
  assert.doesNotMatch(documentMarkdown(english), /Exemple en français/)
})

test("template overlays use effective conditional reading dimensions on the same route", async (t) => {
  const { put, compile } = await workspace(t)
  await put(
    "docs.config.ts",
    `
import { defineDimensions } from "@docs-sdk-dev/core"
export default { dimensions: defineDimensions({
  product: { kind: "preference", values: ["site", "framework"], default: "site" },
  platform: { kind: "preference", values: ["web", "server"], default: "web", when: { product: "framework" } },
}) }
`,
  )
  await put(
    "content/guide/quick.template.ts",
    `
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
export default defineTemplate({ id: "quick", sections: { details: ({ data }) => data.install } })
`,
  )
  await put("content/guide/quick.data.json", '{"install":"Site installation"}')
  await put(
    "content/guide/@product=framework/@platform=web/quick.data.json",
    JSON.stringify({
      $overlay: [{ path: ["install"], from: "Site installation", value: "Framework on Web" }],
    }),
  )
  await put("content/guide/start.md", "---\ntemplate: quick\n---\n# Start")
  const [doc] = await compile()
  assert.ok(doc)
  assert.match(documentMarkdown(doc), /Site installation/)
  const web = doc.contextVariants?.find(({ context }) => context.platform === "web")
  assert.ok(web)
  assert.equal(web.document.route, doc.route)
  assert.match(documentMarkdown(web.document), /Framework on Web/)
  assert.ok(doc.contextVariants?.every(({ context }) => context.product !== "site"))
})
