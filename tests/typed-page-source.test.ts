import { spawnSync } from "node:child_process"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import test, { type TestContext } from "node:test"
import {
  capture,
  createPageAssemblyCache,
  generateProjectDeclarations,
  loadProject,
  pageTitles,
  project,
  projectDeclarations,
} from "@docs-sdk-dev/node/internal/project"
import { documentMarkdown } from "@docs-sdk-dev/core"

async function fixture(t: TestContext) {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/typed-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function put(path: string, source: string) {
    const target = resolve(root, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, source)
  }
  await put("package.json", '{"private":true,"type":"module"}')
  async function compile(assemblies?: ReturnType<typeof createPageAssemblyCache>) {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot)
    return project(snapshot, definition, undefined, undefined, assemblies).compile()
  }
  return { root, put, compile }
}

test("declarations combine document preferences with project availability in translated guides", async (t) => {
  const { root, put } = await fixture(t)
  await put(
    "docs.config.ts",
    `export default {
      dimensions: {
        locale: { values: ["en", "zh-CN"], default: "en", derivation: { from: "en" } },
        framework: { kind: "preference", values: ["solid", "react"], default: "solid" }
      }
    }`,
  )
  await put(
    "content/pages/install.md",
    `---
dimensions: { locale: en }
dimensionDefinitions:
  task: { kind: preference, values: [new, existing], default: new }
---
# Install

:::when{task="existing"}
Use your current project.
:::
`,
  )
  await put(
    "content/pages/react.md",
    "---\ndimensions: { locale: en }\navailability: { framework: react }\n---\n# React\n",
  )
  const declarations = await generateProjectDeclarations(root)
  assert.match(declarations, /"framework": "react" \| "solid"/)
  assert.match(declarations, /"task": "existing" \| "new"/)
})

test("zero-config authoring combines Markdown, MDX, JSON, semantic TS and native TSX through one discovery", async (t) => {
  const { put, compile } = await fixture(t)
  await put("content/index.md", "# Documentation\n\nStart here.")
  await put("content/guide.mdx", "# MDX Guide\n\nLearn more in the [playground](./playground.tsx).")
  await put(
    "content/configuration.json",
    JSON.stringify({
      kind: "document",
      title: "Configuration",
      schemaVersion: 1,
      blocks: [
        { type: "paragraph", children: [{ type: "text", value: "Configure the publication." }] },
      ],
    }),
  )
  await put("content/_components/data.ts", 'export const details = "Authored in TypeScript."')
  await put(
    "content/installation.ts",
    `
    import { content } from "@docs-sdk-dev/core/content"
    import { details } from "./_components/data.js"
    const blocks = [content.heading("Install command")]
    for (const text of [details, "Run the installer."]) blocks.push(content.paragraph(text))
    export default blocks
  `,
  )
  await put(
    "content/single.tsx",
    `
    import { content } from "@docs-sdk-dev/core/content"
    export default content.paragraph("A semantic block in TSX.")
  `,
  )
  await put(
    "content/_components/semantic.tsx",
    `
    import { content } from "@docs-sdk-dev/core/content"
    export default content.paragraph("A semantic alias in TSX.")
  `,
  )
  await put("content/alias.tsx", 'export { default } from "./_components/semantic.tsx"')
  await put(
    "content/options.ts",
    `
    const options = { endpoint: "/api" } as const
    throw new Error("Never execute an ordinary default-exported configuration object")
    export default options
  `,
  )
  await put(
    "content/boolean.ts",
    'throw new Error("Never execute a primitive helper"); export default false',
  )
  await put(
    "content/tools.ts",
    'throw new Error("Never execute a named-only tool"); export const tool = true',
  )
  await put(
    "content/_components/ui.tsx",
    'throw new Error("Never execute the UI in Core"); export default function Widget() { return <button /> }',
  )
  await put(
    "content/playground.tsx",
    `
    import Widget from "./_components/ui"
    import { content } from "@docs-sdk-dev/core/content"
    import { details } from "./_components/data.js"
    export const meta = { title: "Try it", description: "Learn interactively." }
    export const interactive = true
    export const body = content.group([content.heading("Exercise"), content.paragraph(details)])
    export default function Page() { return <Widget /> }
    export function Layout() { return <main /> }
  `,
  )
  await put(
    "content/fallback.tsx",
    `
    import Widget from "./_components/ui"
    export const projection = { markdown: "# Native feature\\n\\nBrowse the native catalog." }
    export default Widget
  `,
  )
  await put("content/empty.tsx", "export default function Page() { return <div /> }")
  const documents = await compile()
  const routes = new Map(documents.map((document) => [document.route, document]))
  assert.deepEqual([...routes.keys()].sort(), [
    "/",
    "/alias/",
    "/configuration/",
    "/empty/",
    "/fallback/",
    "/guide/",
    "/installation/",
    "/playground/",
    "/single/",
  ])
  assert.match(
    documentMarkdown(routes.get("/installation/")!),
    /Authored in TypeScript\.\n\nRun the installer\./,
  )
  assert.match(documentMarkdown(routes.get("/single/")!), /A semantic block in TSX/)
  assert.match(documentMarkdown(routes.get("/alias/")!), /A semantic alias in TSX/)
  assert.equal(routes.get("/alias/")?.nativeView, undefined)
  assert.match(documentMarkdown(routes.get("/guide/")!), /\[playground\]\(\/playground\/\)/)
  const hybrid = routes.get("/playground/")!
  assert.deepEqual(hybrid.nativeView, {
    module: "content/playground.tsx",
    layout: "custom",
    interactive: true,
    semantic: true,
  })
  assert.equal(hybrid.sections[0]?.artifacts[0]?.headings?.[0]?.id, "exercise")
  assert.match(documentMarkdown(hybrid), /Authored in TypeScript/)
  assert.ok(
    hybrid.provenance.some(
      (entry) => entry.source === "content/_components/ui.tsx" && entry.revision,
    ),
  )
  assert.ok(
    hybrid.provenance.some(
      (entry) => entry.source === "content/_components/data.ts" && entry.revision,
    ),
  )
  assert.equal(hybrid.provenance.find((entry) => entry.symbol === "body")?.range?.start, 7)
  assert.equal(routes.get("/fallback/")?.title, "Native feature")
  assert.match(documentMarkdown(routes.get("/fallback/")!), /Browse the native catalog/)
  assert.equal(
    routes
      .get("/empty/")
      ?.sections[0]?.artifacts[0]?.losses?.find((loss) => loss.kind === "native-view")?.severity,
    "warning",
  )

  await put("content/_components/data.ts", 'export const details = "Updated helper."')
  assert.match(
    documentMarkdown((await compile()).find((doc) => doc.route === "/installation/")!),
    /Updated helper/,
  )
  await put("content/installation.md", "# Collision")
  await assert.rejects(compile, {
    code: "DOCS_PAGE_INVALID",
    message: /installation.md and content\/installation.ts/,
  })
})

test("typed page discovery honors config patterns, placement and directory navigation", async (t) => {
  const { root, put, compile } = await fixture(t)
  await put(
    "docs.config.ts",
    `export default { pageDiscovery: {
    include: ["manual/**/*"], exclude: ["manual/**/tool.ts"],
    map: ({path}) => path.replace(/^manual\\//, "")
  } }`,
  )
  await put("manual/guide/_meta.json", '{"title":"Manual","pages":["answer"]}')
  await put(
    "manual/guide/answer.ts",
    'export default { type: "paragraph", children: [{ type: "text", value: "Forty-two." }] }',
  )
  await put("manual/guide/tool.ts", 'throw new Error("Excluded module"); export default {}')
  const documents = await compile()
  assert.deepEqual(
    documents.map((doc) => doc.route),
    ["/guide/answer/"],
  )
  const snapshot = await capture(root)
  await loadProject(root, snapshot)
  assert.deepEqual(pageTitles(snapshot), { guide: "Manual" })
})

test("author page errors name the export and line, and local imports cannot escape the project", async (t) => {
  const { root, put, compile } = await fixture(t)
  await put(
    "content/invalid.ts",
    '\n\nexport const meta = { title: 25 }\nexport default { type: "paragraph", children: [] }',
  )
  await assert.rejects(compile, (error) => {
    assert.ok(error instanceof Error)
    assert.equal(error.message, "title must be non-empty text.")
    assert.equal((error as { location?: { source: string; line: number } }).location?.line, 3)
    return true
  })
  await rm(resolve(root, "content/invalid.ts"))
  const sibling = await mkdtemp(resolve(".docs-sdk/not-a-page-"))
  t.after(() => rm(sibling, { recursive: true, force: true }))
  await writeFile(resolve(sibling, "payload.mjs"), 'throw new Error("Outside project module ran")')
  await put(
    "content/escape.ts",
    `import "../../${sibling.split("/").at(-1)}/payload.mjs"
    export default { type: "paragraph", children: [] }`,
  )
  await assert.rejects(compile, {
    code: "DOCS_SNAPSHOT_INPUT",
    message: /inside the captured project/,
  })
})

test("plain directory authors can use TypeScript without a package manifest or config", async (t) => {
  const { root, put, compile } = await fixture(t)
  await rm(resolve(root, "package.json"))
  await put(
    "content/no-config.ts",
    'export default { type: "paragraph", children: [{ type: "text", value: "No configuration required." }] }',
  )
  await put("content/config-value.ts", 'throw new Error("Not a document"); export default "value"')
  const [document, ...rest] = await compile()
  assert.equal(document?.route, "/no-config/")
  assert.equal(rest.length, 0)
  assert.match(documentMarkdown(document!), /No configuration required/)
})

test("a snapshot-marked upstream TS file remains data and cannot become an executable author page", async (t) => {
  const { root, put } = await fixture(t)
  const file = "content/pages/guide/remote.tsx"
  await put(
    file,
    'throw new Error("Remote code must not execute"); export default function Page() { return <main /> }',
  )
  await put("content/pages/guide/policy.md", "# Local policy")
  const snapshot = await capture(root)
  const captured = snapshot.files.get(file)!
  snapshot.files.set(file, {
    ...captured,
    git: { source: "untrusted", path: "remote.tsx", commit: "a".repeat(40), ownership: "upstream" },
  })
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  assert.deepEqual(
    documents.map((page) => page.route),
    ["/guide/policy/"],
  )
})

test("a TypeScript body participates in scoped editions, ValueRefs and existing templates", async (t) => {
  const { put, compile } = await fixture(t)
  await put(
    "content/templates/guide.template.ts",
    `
    import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    export default defineTemplate({
      id: "guide",
      source: "content/templates/guide.template.ts",
      sections: [{ id: "body", title: "Instructions", build: () => ({ markdown: "Default instructions." }) }],
    })
  `,
  )
  await put(
    "content/pages/guide/@locale=fr/installation.ts",
    `
    import { content } from "@docs-sdk-dev/core/content"
    import { value } from "@docs-sdk-dev/core"
    export const meta = { title: "Installation", template: "guide" }
    export default content.group([content.paragraph("Language in the authored body:"), content.value(value.context("locale"))])
  `,
  )
  const [document] = await compile()
  assert.equal(document?.route, "/guide/locale/fr/installation/")
  assert.equal(document?.mode, "template")
  assert.equal(document?.template?.id, "guide")
  assert.match(
    documentMarkdown(document!),
    /Instructions[\s\S]*Language in the authored body:[\s\S]*fr/,
  )
})

test("tracked fact and helper changes preserve reusable unrelated Markdown and TS assemblies", async (t) => {
  const { put, compile } = await fixture(t)
  const assemblies = createPageAssemblyCache()
  await put("content/plain.md", "# Plain\n\nOrdinary Markdown.")
  await put(
    "content/shared.ts",
    `
    import { content } from "@docs-sdk-dev/core/content"
    import { shared } from "./_components/shared.js"
    export default content.paragraph(shared)
  `,
  )
  await put(
    "content/independent.ts",
    `
    import { content } from "@docs-sdk-dev/core/content"
    export default content.paragraph("Independent typed content.")
  `,
  )
  await put(
    "content/dependent.ts",
    `
    import { content } from "@docs-sdk-dev/core/content"
    export default content.include("fragment:guide/shared")
  `,
  )
  await put("content/_components/shared.ts", 'export const shared = "Before the helper edit."')
  const before = await compile(assemblies)
  assert.match(
    documentMarkdown(before.find((page) => page.route === "/dependent/")!),
    /Before the helper edit/,
  )
  assert.deepEqual(assemblies.stats(), { compiled: 4, reused: 0 })
  await put("content/_components/shared.ts", 'export const shared = "After the helper edit."')
  const after = await compile(assemblies)
  assert.match(
    documentMarkdown(after.find((page) => page.route === "/dependent/")!),
    /After the helper edit/,
  )
  assert.deepEqual(assemblies.stats(), { compiled: 6, reused: 2 })
})

test("TypeScript author pages reuse existing scoped, bound, and controlled dynamic content", async (t) => {
  const { put, compile } = await fixture(t)
  await put(
    "docs.config.ts",
    `
    import { defineContext } from "@docs-sdk-dev/core/context"
    export default { context: defineContext({ keys: [{ id: "manager", default: "npm", values: ["npm", "bun"] }],
      grants: { Dynamic: { read: ["manager"] }, Tabs: { read: ["manager"], write: ["manager"] } }
    }) }
  `,
  )
  await put(
    "content/pages/guide/compose.ts",
    `
    import { content } from "@docs-sdk-dev/core/content"
    import { value } from "@docs-sdk-dev/core"
    export default [
      ...content.scope({ context: { manager: "bun" }, children: [
        content.group([content.value(value.context("manager"))])
      ] }),
      content.dynamic(({ context }) => content.group([content.paragraph("Dynamic: " + context.get("manager"))])),
      content.tabs({ bind: value.bind(value.context("manager")), items: [
        { value: "npm", label: "npm", content: content.code("npm install") },
        { value: "bun", label: "Bun", content: content.code("bun install") },
      ] }),
    ]
  `,
  )
  const [document] = await compile()
  const markdown = documentMarkdown(document!)
  assert.match(markdown, /bun[\s\S]*Dynamic: npm[\s\S]*npm install/)
  const artifacts = document?.sections[0]?.artifacts ?? []
  assert.ok(artifacts.some((artifact) => artifact.html.includes("bun install")))
  assert.ok(
    artifacts.some((artifact) => artifact.valueReads?.some((read) => read.ref.key === "manager")),
  )
})

test("static native view dependencies cannot resolve outside the captured project", async (t) => {
  const { root, put, compile } = await fixture(t)
  const sibling = await mkdtemp(resolve(".docs-sdk/not-a-native-page-"))
  t.after(() => rm(sibling, { recursive: true, force: true }))
  const outside = resolve(sibling, "external.mjs")
  await writeFile(outside, 'export const message = "External view dependency"')
  await put(
    "content/_parts/view.tsx",
    `import { message } from ${JSON.stringify(outside)}
export default function View() { return <p>{message}</p> }`,
  )
  await put("content/demo.tsx", 'export { default } from "./_parts/view.tsx"')
  await assert.rejects(compile, {
    code: "DOCS_SNAPSHOT_INPUT",
    location: { source: "content/_parts/view.tsx", line: 1 },
  })
  await put(
    "content/_parts/view.tsx",
    `import type { LocalTypes } from ${JSON.stringify(outside)}\nexport default function View() { return <p>{null as LocalTypes}</p> }`,
  )
  assert.equal((await compile())[0]?.nativeView?.module, "content/demo.tsx")
  await rm(resolve(root, "content/demo.tsx"))
  await put("content/guide-source.md", "Safe portable body.")
  await put(
    "docs.config.ts",
    'export default { pages: [{id:"demo",scope:"guide",title:"Demo",file:"content/guide-source.md",nativeView:{module:"content/_parts/view.tsx"}}] }',
  )
  await put(
    "content/_parts/view.tsx",
    `import { message } from "../../../${sibling.split("/").at(-1)}/external.mjs"
export default function View() { return <p>{message}</p> }`,
  )
  await assert.rejects(compile, {
    code: "DOCS_SNAPSHOT_INPUT",
    location: { source: "content/_parts/view.tsx", line: 1 },
  })
})

test("an authored semantic page retains native require APIs in captured CommonJS helpers", async (t) => {
  const { put, compile } = await fixture(t)
  await put("content/_components/text.cjs", 'module.exports = "Documentation from CommonJS."')
  await put(
    "content/_components/settings.cjs",
    `
    if (!require.cache || !require.extensions || !require.resolve("./text.cjs")) {
      throw new Error("Missing CommonJS APIs")
    }
    module.exports = require("./text.cjs")
  `,
  )
  await put(
    "content/cjs.ts",
    `
    import text from "./_components/settings.cjs"
    export default { type: "paragraph", children: [{ type: "text", value: text }] }
  `,
  )
  assert.match(documentMarkdown((await compile())[0]!), /Documentation from CommonJS/)
})

test("templates bind colocated Source records by physical owner and keep their access and provenance", async (t) => {
  const { put, compile } = await fixture(t)
  await put(
    "docs.config.ts",
    `import { defineAccess } from "@docs-sdk-dev/core/access"
     export default { access: defineAccess({ context: () => ({}), policies: { internal: () => false } }) }`,
  )
  await put(
    "content/templates/notice.template.ts",
    `import { defineTemplate } from "@docs-sdk-dev/core/authoring"
     export default defineTemplate({
       id: "notice",
       source: "content/templates/notice.template.ts",
       sections: [{ id: "detail", build: ({ data }) => ({ markdown: data.message }) }],
     })`,
  )
  await put("content/pages/guide/install.md", "---\ntemplate: notice\n---\n# Install")
  await put("content/pages/guide/upgrade.md", "---\ntemplate: notice\n---\n# Upgrade")
  await put(
    "content/pages/guide/install.source.ts",
    `import { inlineSource } from "@docs-sdk-dev/core/sources"
     export default inlineSource(() => [
       { id: "other", title: "Other", data: { message: "Another result" } },
       { id: "install", title: "Install", access: "internal", data: { message: "Restricted steps" } },
     ])`,
  )
  await put(
    "content/pages/guide/source.ts",
    `import { inlineSource } from "@docs-sdk-dev/core/sources"
     export default inlineSource(() => [
       { id: "install", title: "Install", data: { message: "Shadowed directory data" } },
       { id: "upgrade", title: "Upgrade", data: { message: "Directory defaults" } },
     ])`,
  )
  const pages = await compile()
  const install = pages.find((page) => page.identity.id === "install")!
  const upgrade = pages.find((page) => page.identity.id === "upgrade")!
  assert.match(documentMarkdown(install), /Restricted steps/)
  assert.doesNotMatch(documentMarkdown(install), /Shadowed directory data/)
  assert.ok(
    install.provenance.some(({ source }) => source === "content/pages/guide/install.source.ts"),
  )
  assert.ok(install.access?.includes("internal"))
  assert.match(documentMarkdown(upgrade), /Directory defaults/)

  await put(
    "content/pages/guide/install.md",
    "---\ntemplate: notice\nsourceBinding: { source: guide/install, record: other }\n---\n# Install",
  )
  assert.match(
    documentMarkdown((await compile()).find((page) => page.identity.id === "install")!),
    /Another result/,
  )
  await put(
    "content/pages/guide/install.md",
    "---\ntemplate: notice\nsourceBinding: { source: guide/install, record: missing }\n---\n# Install",
  )
  await assert.rejects(compile(), {
    code: "DOCS_SOURCE_INVALID",
    location: { source: "content/pages/guide/install.md", field: "sourceBinding" },
  })
  await put(
    "content/pages/guide/install.md",
    "---\ntemplate: notice\nsourceBinding: null\ndata: { message: Authored data }\n---\n# Install",
  )
  const authored = (await compile()).find((page) => page.identity.id === "install")!
  assert.match(documentMarkdown(authored), /Authored data/)
  assert.ok(!authored.access?.includes("internal"))
})

test("a title-only page takes its portable body from a matching Source record", async (t) => {
  const { root, put, compile } = await fixture(t)
  await put(
    "docs.config.ts",
    `import { defineAccess } from "@docs-sdk-dev/core/access"
     export default { access: defineAccess({ context: () => ({}), policies: { internal: () => false } }) }`,
  )
  await put("content/pages/guide/overview.md", "# Handbook title")
  await put("content/pages/guide/authored.md", "# Authored\n\nKeep my original prose.")
  await put("content/pages/guide/disabled.md", "---\nsourceBinding: null\n---\n# Disabled")
  await put(
    "content/pages/guide/source.ts",
    `import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource([
      { id: "overview", title: "Producer title", access: "internal", replace: { markdown: "## Settings\\n\\nLoaded from a Source." } },
      { id: "authored", title: "Authored", replace: { markdown: "Do not replace intentional prose." } },
      { id: "disabled", title: "Disabled", replace: { markdown: "Do not bind a disabled Source." } },
    ])`,
  )
  const pages = await compile()
  const page = (id: string) => pages.find((entry) => entry.identity.id === id)!
  assert.equal(page("overview").title, "Handbook title")
  assert.match(documentMarkdown(page("overview")), /Loaded from a Source/)
  assert.ok(
    page("overview").provenance.some(({ source }) => source === "content/pages/guide/source.ts"),
  )
  assert.match(documentMarkdown(page("authored")), /Keep my original prose/)
  assert.doesNotMatch(documentMarkdown(page("disabled")), /Do not bind/)
  assert.equal(pages.length, 3)
  assert.ok(page("overview").access?.includes("internal"))
  const snapshot = await capture(root)
  const model = project(snapshot, await loadProject(root, snapshot))
  const draft = await model.draft("content/pages/guide/overview.md", "# Unsaved title")
  assert.equal(draft.document.title, "Unsaved title")
  assert.match(documentMarkdown(draft.document), /Loaded from a Source/)
})

test("type generation exposes Source outputs, template contracts and scoped links", async (t) => {
  const { root, put } = await fixture(t)
  await put(
    "content/pages/guide/settings.md",
    "# Settings\n\n## Use the console\n\nOpen the console.",
  )
  await put(
    "content/templates/notice.template.ts",
    `import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    import { fromJsonSchema } from "@docs-sdk-dev/core"
    export default defineTemplate({
      id: "notice",
      schema: fromJsonSchema({ type: "object", properties: { published: { type: "boolean" } }, required: ["published"] }),
      sections: [{ id: "body", build: () => ({ markdown: "Notice" }) }],
    })`,
  )
  await put(
    "content/sources/schedule.source.ts",
    `import { defineSource } from "@docs-sdk-dev/core/sources"
    import { fromJsonSchema } from "@docs-sdk-dev/core"
    export default defineSource({
      id: "schedule",
      options: fromJsonSchema({ type: "object" }),
      record: fromJsonSchema({ type: "object", properties: { hour: { type: "number" } }, required: ["hour"] }),
      load: () => ({ records: [{ id: "morning", data: { hour: 9 } }] }),
    })({})`,
  )
  await put(
    "schemas/amount.ts",
    `import type { StandardSchemaV1 } from "@docs-sdk-dev/core"
    export const amount = {
      "~standard": {
        version: 1 as const,
        vendor: "fixture",
        types: undefined as { input: { amount: string }; output: { amount: number } } | undefined,
        validate: (value: unknown): StandardSchemaV1.Result<{ amount: number }> =>
          typeof (value as { amount?: unknown })?.amount === "string"
          ? { value: { amount: Number((value as { amount: string }).amount) } }
          : { issues: [{ message: "Expected a numeric string." }] },
        jsonSchema: {
          object(type: "string" | "number") {
            return { type: "object", properties: { amount: { type } }, required: ["amount"] }
          },
          input({ target }: { target: string }) {
            if (target !== "draft-2020-12") throw Error("Unsupported draft")
            return this.object("string")
          },
          output({ target }: { target: string }) {
            if (target !== "draft-2020-12") throw Error("Unsupported draft")
            return this.object("number")
          },
        },
      },
    }`,
  )
  await put(
    "content/templates/projected.template.ts",
    `import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    import { amount } from "../../schemas/amount.js"
    export default defineTemplate({ schema: amount, sections: {
      body: ({ data }) => data.amount.toFixed(2),
    } })`,
  )
  await put(
    "content/sources/projected.source.ts",
    `import { defineSource } from "@docs-sdk-dev/core/sources"
    import { fromJsonSchema } from "@docs-sdk-dev/core"
    import { amount } from "../../schemas/amount.js"
    export default defineSource({
      options: fromJsonSchema({ type: "object" }),
      record: amount,
      load: () => ({ records: [{ id: "entry", data: { amount: "7" } }] }),
    })({})`,
  )
  await put(
    "content/components/projected.component.ts",
    `import { defineComponent } from "@docs-sdk-dev/core"
    import { amount } from "../../schemas/amount.js"
    export default defineComponent({
      name: "ProjectedAmount",
      schema: amount,
      markdown: ({ props }) => props.amount.toFixed(2),
    })`,
  )
  await put(
    "content/pages/guide/projected.mdx",
    '# Projected amount\n\n<ProjectedAmount amount="8" />\n',
  )
  await put(
    "content/templates/runtime.template.ts",
    `import { defineTemplate } from "@docs-sdk-dev/core/authoring"
    const schema = {
      "~standard": {
        version: 1 as const,
        vendor: "fixture",
        types: undefined as { input: { amount: string }; output: { amount: number } } | undefined,
        validate: () => ({ value: { amount: 1 } }),
      },
    }
    export default defineTemplate({ schema, sections: {
      body: ({ data }) => data.amount.toFixed(2),
    } })`,
  )
  await put(
    "content/sources/reading.source.ts",
    `import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource([{ id: "morning", title: "Morning", data: { temperature: 7, unit: "C" as const } }])`,
  )
  await put(
    "content/pages/guide/validated.md",
    '---\ntemplate: runtime\nsourceBinding: { source: reading, record: morning }\ndata: { amount: "1" }\n---\n# Validated amount',
  )
  await put(
    "content/pages/guide/settings.value.json",
    '{"release":{"major":2},"features":["import"]}',
  )
  await put("content/products/[product]/_meta.json", '{"params":{"product":["reader"]}}')
  await put("content/products/[product]/index.md", "# Product\n\nA generated route.")
  await put("content/pages/guide/value.json", '{"release":"fallback","label":"Default"}')
  await put(
    "content/pages/guide/notice.md",
    "---\ntemplate: notice\ndata: { published: true }\n---\n# Notice",
  )
  await put(
    "content/pages/guide/@locale=fr/settings.md",
    "# Réglages\n\n## Console française\n\nOuvrez la console.",
  )
  const types = await generateProjectDeclarations(root)
  assert.match(
    types,
    /"\/guide\/settings\/": \{ anchors: "body" \| "use-the-console"; values: \{ "release": \{ "major": number \}; "label": string; "features": Array<string> \}; template: null \}/,
  )
  assert.match(types, /"\/guide\/notice\/": \{ anchors: "body"; values: .*; template: "notice" \}/)
  assert.match(types, /interface DocumentRouteParameters \{\s+[^\n]+: \{ "product": string \}/)
  assert.match(
    types,
    /interface ValueResources \{[\s\S]+?[^\n]+: \{ "release": \{ "major": number \}; "features": Array<string> \}/,
  )
  assert.match(types, /^  "schedule": \{ "hour": number \}$/m)
  assert.match(types, /^  "notice": \{ "published": boolean \}$/m)
  assert.match(
    types,
    /interface DocumentAnchors \{[\s\S]+?"guide\/settings": [^\n]+"use-the-console"/,
  )
  await put("project.d.ts", types)
  const snapshot = await capture(root)
  const definition = await loadProject(root, snapshot)
  const documents = await project(snapshot, definition).compile()
  assert.match(
    documentMarkdown(documents.find((doc) => doc.route === "/guide/projected/")!),
    /8\.00/,
  )
  await put(
    ".docs-sdk/project.d.ts",
    projectDeclarations({ snapshot, definition, documents }, ".."),
  )
  await put(
    "check.ts",
    `
    import type { ComponentProps, DocumentLink, DocumentSourceBinding, DocumentSourceData, DocumentTemplate, DocumentValues, SourceData, TemplateData, TemplateInput } from "./project"
    import projectedSource from "./content/sources/projected.source"
    import type { SourceInstance } from "@docs-sdk-dev/core/sources"
    import type { TemplateData as BuiltTemplateData } from "./.docs-sdk/project"
    const english: DocumentLink<"guide/settings"> = "/guide/settings/#use-the-console"
    // @ts-expect-error The French edition has its own headings.
    const wrong: DocumentLink<"guide/settings"> = "/fr/guide/settings/#use-the-console"
    const selected: DocumentTemplate<"/guide/notice/"> = "notice"
    const effective: DocumentValues<"/guide/settings/"> = {
      release: { major: 2 }, label: "Default", features: ["import"]
    }
    const input: TemplateInput<"runtime"> = { amount: "1" }
    const output: TemplateData<"runtime"> = { amount: 1 }
    const source: SourceData<"reading"> = { temperature: 7, unit: "C" }
    const binding: DocumentSourceBinding<"/guide/validated/"> = { source: "reading", record: "morning" }
    const dataFromRoute: DocumentSourceData<"/guide/validated/"> = source
    const component: ComponentProps<"ProjectedAmount"> = { amount: "8" }
    const projectedInput: TemplateInput<"projected"> = { amount: "7" }
    const projectedOutput: TemplateData<"projected"> = { amount: 7 }
    const projectedData: SourceData<"projected"> = projectedOutput
    const typeOfAdapter: SourceInstance<{ amount: number }> = projectedSource
    // @ts-expect-error The published component receives source text and validates it before rendering.
    const invalidComponent: ComponentProps<"ProjectedAmount"> = projectedOutput
    // @ts-expect-error The published source contains the transformed record.
    const invalidRecord: SourceData<"projected"> = projectedInput
    const built: BuiltTemplateData<"runtime"> = output
    // @ts-expect-error Template input and output have different types.
    const invalidOutput: TemplateData<"runtime"> = input
    // @ts-expect-error The validator requires text before transforming the amount.
    const invalidInput: TemplateInput<"runtime"> = output
    // @ts-expect-error Check literal values from the TypeScript Source.
    const invalidSource: SourceData<"reading"> = { temperature: 7, unit: "F" }
    // @ts-expect-error This route consumes the selected morning record.
    const wrongRecord: DocumentSourceBinding<"/guide/validated/"> = { ...binding, record: "evening" }
  `,
  )
  const checked = spawnSync(
    process.execPath,
    [
      resolve("node_modules/typescript-native/bin/tsc"),
      "--ignoreConfig",
      "--strict",
      "--noEmit",
      resolve(root, "check.ts"),
    ],
    { cwd: root, encoding: "utf8" },
  )
  assert.equal(checked.status, 0, checked.stdout + checked.stderr)
})
