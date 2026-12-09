import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import test from "node:test"
import { createSemanticReader, openDocs } from "@docs-sdk-dev/reader"
import { buildSemanticIndex, type Document } from "../packages/core/src/index.ts"
import { createMcpServer } from "../packages/cli/src/mcp.ts"
import { buildSite } from "../packages/site/src/build.ts"
import { servePreview } from "../packages/site/src/dev.js"
import { serveSite } from "../packages/site/src/site-server.ts"

test(
  "the pinned Reader and MCP agree on combined preferences, headings and availability",
  { timeout: 60_000 },
  async (t) => {
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/context-driven-"))
    t.after(() => rm(root, { recursive: true, force: true }))
    async function file(path: string, content: string) {
      const target = resolve(root, path)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, content)
    }

    await file(
      "docs.config.ts",
      `
    import { defineExample } from "@docs-sdk-dev/core"
    const fieldExample = defineExample({
      id: "field-calibration", source: "field-example.tsx",
      markdown: "Example calibration is active.",
      when: ["all", { framework: ["react", "next"] }, ["not", { database: "sqlite" }]],
    })
    export default {
      examples: [fieldExample],
      templates: [{ id: "example-template", source: "docs.config.ts",
        sections: [{ id: "sample",
          build: () => [{ markdown: "Portable template example." }, fieldExample],
        }],
      }],
      pages: [{ scope: "guide", id: "example-parts", title: "Example parts", file: "docs.config.ts",
        parts: [{ markdown: "Portable authoring parts." }, fieldExample]
      }],
      dimensions: {
        framework: {kind: "preference", values: ["solid", "react", "next"], default: "solid"}
      }
    }
  `,
    )
    await file(
      "field-example.tsx",
      "export default () => <span>Example calibration is active.</span>",
    )
    await file(
      "content/pages/guide/example-markdown.md",
      "# Conditional Markdown example\n\n:::example field-calibration\n:::\n",
    )
    await file(
      "content/pages/guide/example-mdx.mdx",
      '# Conditional MDX example\n\n<Example ref="field-calibration" />\n',
    )
    await file(
      "content/pages/guide/example-template.md",
      "---\ntemplate: example-template\ndata: {}\n---\n# Conditional template example\n",
    )
    await file(
      "content/pages/guide/example-include.mdx",
      '# Conditional transclusion\n\n<Include src="./example-mdx.mdx" />\n',
    )
    await file(
      "node_modules/community-data/package.json",
      '{"name":"community-data","type":"module","exports":"./index.js","version":"1.0.0"}',
    )
    await file(
      "node_modules/community-data/index.js",
      `export default {
        id: "community/data", version: "1.0.0",
        dimensions: { database: { values: ["sqlite", "postgres"], default: "sqlite" } },
      }`,
    )
    await file(
      "content/extensions/database.extension.ts",
      'export { default } from "community-data"',
    )
    await file(
      "content/pages/guide/setup.mdx",
      `# Setup

Shared introduction.

<ContextContent>
<When framework="react" database="postgres">

## React on Postgres

reactpostgrestoken aggregate query

</When>
<When framework="react">

## React on SQLite

reactsqlitetoken aggregate query

</When>
<When>

## Shared setup

sharedsetuptoken aggregate query

</When>
</ContextContent>
`,
    )
    await file(
      "content/pages/guide/native.md",
      `---
availability: { framework: next }
order: 10
---
# Native host

serverassemblytoken aggregate query
`,
    )
    await file(
      "content/pages/guide/deployment/_meta.json",
      JSON.stringify({ defaults: { when: { framework: ["react", "next"] } } }),
    )
    await file(
      "content/pages/guide/deployment/field/_meta.json",
      JSON.stringify({ defaults: { when: ["not", { database: "sqlite" }] } }),
    )
    await file(
      "content/pages/guide/deployment/field/diagnostics.md",
      `---
when: [any, { framework: react }, { database: postgres }]
---
# Field diagnostics

## Probe station

fielddiagnosticstoken station acoustics
`,
    )
    await file("content/pages/guide/navigation-only.md", "# Navigation only")
    await file(
      "content/pages/guide/directives.md",
      [
        "# Markdown conditions",
        "",
        ':::when{framework="react next"}',
        "",
        "Visible to React and Next readers.",
        "",
        ':::when{database="postgres"}',
        "",
        "Nested PostgreSQL instructions.",
        "",
        ":::",
        "",
        ":::",
        "",
        "```md",
        ':::when{literal="unknown"}',
        ":::",
        "```",
      ].join("\n"),
    )
    await file(
      "content/conditional.template.json",
      JSON.stringify({
        id: "conditional",
        sections: [
          { id: "shared", title: "Shared", markdown: "All reading contexts." },
          {
            id: "server",
            title: "Server setup",
            markdown: "### Server procedure\n\nServer-only section marker.",
            required: true,
            when: ["all", { framework: ["react", "next"] }, ["not", { database: "sqlite" }]],
          },
        ],
      }),
    )
    await file(
      "content/pages/guide/conditional.md",
      "---\ntemplate: conditional\ndata: {}\n---\n# Conditional sections\n",
    )
    await file(
      "content/releases/item.collection.ts",
      `import { defineCollection } from "@docs-sdk-dev/core/authoring"
      import { inlineSource } from "@docs-sdk-dev/core/sources"
      import { defineExample } from "@docs-sdk-dev/core"
      const calibration = defineExample({
        id: "release-calibration", source: "field-example.tsx",
        markdown: "Release example calibration is active.",
        when: ["not", { database: "sqlite" }],
      })
      export default defineCollection({
        scope: "releases",
        from: inlineSource([
          { id: "current", title: "Current release", data: {} },
          { id: "preview", title: "Preview release", data: {},
            when: ["all", { framework: ["react", "next"] }, ["not", { database: "sqlite" }]] },
        ]),
        template: {
          id: "release", source: "content/releases/item.collection.ts",
          sections: [
            { id: "shared", title: "Shared", build: () => ({ markdown: "Shared release information." }) },
            { id: "server", title: "Server setup", when: { framework: "next" },
              build: () => [{ markdown: "Release-only section marker." }, calibration] },
          ],
        },
      })`,
    )

    await file(
      "content/navigation/sidebar.navigation.ts",
      `
      import { defineNavigation, nav } from "@docs-sdk-dev/core"
      export default defineNavigation([
        nav.directory("guide"),
        nav.link("React deployment resources", "https://example.com/deployment", { when: { framework: "react" } }),
      ])
    `,
    )
    const { inventoryRevision } = await buildSite(root, { ssr: true })
    const docs = await openDocs({
      revision: inventoryRevision,
      host: {
        sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
        readBytes: (path) => readFile(resolve(root, "dist/site", path)),
      },
    })
    const identity = { scope: "guide", id: "setup" }
    const context = { framework: "react", database: "postgres" }
    const selected = await docs.withContext(context).read("guide/setup")
    assert.equal(selected.status, "exact")
    assert.ok(selected.status === "exact")
    assert.match(selected.value.markdown, /Shared introduction.*React on Postgres/s)
    assert.doesNotMatch(selected.value.markdown, /reactsqlitetoken|sharedsetuptoken/)
    assert.match(
      (await docs.reader.read(identity, "body", "react-on-postgres", context))!.markdown,
      /reactpostgrestoken/,
    )
    assert.equal(await docs.reader.read(identity, "body", "shared-setup", context), null)
    assert.deepEqual(
      docs.reader.outline(identity, undefined, context)?.map(({ anchor }) => anchor),
      ["react-on-postgres"],
    )

    const directive = await docs.withContext(context).read("guide/directives")
    assert.ok(directive.status === "exact")
    assert.match(directive.value.markdown, /Visible to React and Next readers/)
    assert.match(directive.value.markdown, /Nested PostgreSQL instructions/)
    const sqlite = await docs.withContext({ framework: "react" }).read("guide/directives")
    assert.ok(sqlite.status === "exact")
    assert.match(sqlite.value.markdown, /Visible to React and Next readers/)
    assert.doesNotMatch(sqlite.value.markdown, /Nested PostgreSQL instructions/)
    const directiveDefault = await docs.read("guide/directives")
    assert.ok(directiveDefault.status === "exact")
    assert.doesNotMatch(directiveDefault.value.markdown, /Visible to React and Next readers/)
    assert.match(directiveDefault.value.markdown, /:::when\{literal="unknown"\}/)

    const guide = await docs.withContext(context).read("guide/conditional")
    assert.ok(guide.status === "exact")
    assert.match(guide.value.markdown, /Server-only section marker/)
    const conditionalOutline = docs.reader.outline(
      { scope: "guide", id: "conditional" },
      undefined,
      context,
    )
    assert.match(JSON.stringify(conditionalOutline), /server-procedure/)
    const guideDefault = await docs.read("guide/conditional")
    assert.ok(guideDefault.status === "exact")
    assert.doesNotMatch(guideDefault.value.markdown, /Server-only section marker/)

    const release = await docs.withContext({ framework: "next" }).read("releases/current")
    assert.ok(release.status === "exact")
    assert.match(release.value.markdown, /Release-only section marker/)
    const releaseDefault = await docs.read("releases/current")
    assert.ok(releaseDefault.status === "exact")
    assert.doesNotMatch(releaseDefault.value.markdown, /Release-only section marker/)

    assert.equal((await docs.read("releases/preview")).status, "unavailable")
    assert.equal((await docs.withContext(context).read("releases/preview")).status, "exact")
    assert.equal(
      (await docs.withContext({ framework: "next" }).read("releases/preview")).status,
      "unavailable",
    )

    const diagnostics = { scope: "guide/deployment/field", id: "diagnostics" }
    assert.equal(docs.reader.lookup(diagnostics)?.title, "Field diagnostics")
    assert.equal(docs.reader.outline(diagnostics), null)
    assert.equal(docs.reader.context(diagnostics).status, "unavailable")
    assert.equal(
      docs.reader.context(diagnostics, { requested: { framework: "solid", database: "postgres" } })
        .status,
      "unavailable",
    )
    assert.equal(
      docs.reader.context(diagnostics, { requested: { framework: "react" } }).status,
      "unavailable",
    )
    assert.equal((await docs.read("guide/deployment/field/diagnostics")).status, "unavailable")
    assert.equal(
      (await docs.withContext(context).read("guide/deployment/field/diagnostics")).status,
      "exact",
    )
    assert.match(
      (await docs.reader.read(diagnostics, "body", "probe-station", context))!.markdown,
      /fielddiagnosticstoken/,
    )
    assert.doesNotMatch(
      JSON.stringify(docs.reader.navigation(selected.identity)),
      /Field diagnostics/,
    )
    assert.match(
      JSON.stringify(docs.reader.navigation(selected.identity, "sidebar", undefined, context)),
      /Field diagnostics/,
    )
    assert.equal(
      (await docs.resolve("document:guide/deployment/field/diagnostics")).status,
      "unsupported-context",
    )
    assert.equal(
      (await docs.withContext(context).resolve("section:guide/deployment/field/diagnostics#body"))
        .status,
      "exact",
    )
    const hiddenSearch = await docs.search("fielddiagnosticstoken")
    assert.ok(!hiddenSearch.some((hit) => hit.route.includes("/diagnostics/")))
    const shownSearch = await docs.withContext(context).search("fielddiagnosticstoken")
    assert.ok(shownSearch.some((hit) => hit.route.includes("/diagnostics/")))

    for (const page of [
      "example-markdown",
      "example-mdx",
      "example-parts",
      "example-template",
      "example-include",
    ]) {
      const defaultExample = await docs.read("guide/" + page)
      assert.equal(defaultExample.status, "exact")
      assert.doesNotMatch(defaultExample.value.markdown, /Example calibration is active/)
      const activeExample = await docs.withContext(context).read("guide/" + page)
      assert.equal(activeExample.status, "exact")
      assert.match(activeExample.value.markdown, /Example calibration is active/)
      const inactiveExample = await docs.withContext({ framework: "next" }).read("guide/" + page)
      assert.equal(inactiveExample.status, "exact")
      assert.doesNotMatch(inactiveExample.value.markdown, /Example calibration is active/)
    }

    const previewWithoutCalibration = await docs
      .withContext({ framework: "next" })
      .read("releases/current")
    assert.equal(previewWithoutCalibration.status, "exact")
    assert.match(previewWithoutCalibration.value.markdown, /Release-only section marker/)
    assert.doesNotMatch(
      previewWithoutCalibration.value.markdown,
      /Release example calibration is active/,
    )
    const previewWithCalibration = await docs
      .withContext({ framework: "next", database: "postgres" })
      .read("releases/current")
    assert.equal(previewWithCalibration.status, "exact")
    assert.match(previewWithCalibration.value.markdown, /Release example calibration is active/)

    const native = { scope: "guide", id: "native" }
    assert.equal(docs.reader.context(native, { requested: context }).status, "unavailable")
    assert.equal((await docs.withContext(context).read("guide/native")).status, "unavailable")
    assert.equal(
      (await docs.withContext({ framework: "next" }).read("guide/native")).status,
      "exact",
    )
    const exact = selected.identity
    assert.doesNotMatch(
      JSON.stringify(docs.reader.navigation(exact, "sidebar", undefined, context)),
      /Native host/,
    )
    assert.match(
      JSON.stringify(docs.reader.navigation(exact, "sidebar", undefined, { framework: "next" })),
      /Native host/,
    )

    const client = createMcpServer({ root, allow: ["read"], advanced: true })
    interface ToolResults {
      docs_read: { markdown: string; inventoryRevision: string }
      docs_context: {
        status: string
        results: { markdown: string; context: Record<string, string> }[]
      }
      docs_search: { results: { snippet: string; route: string }[] }
    }
    async function call<Name extends keyof ToolResults>(name: Name, args: Record<string, unknown>) {
      const message = await client.handle({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      })
      assert.ok(message && "result" in message)
      const result = message.result as { isError?: boolean; content: { text: string }[] }
      assert.ok(!result.isError, JSON.stringify(result.content))
      return JSON.parse(result.content[0]!.text) as ToolResults[Name]
    }
    const preview = await servePreview(root, { host: "127.0.0.1", port: 0 })
    t.after(preview.close)
    const previewPage = (query: string) =>
      fetch(preview.url + "guide/navigation-only/" + query).then((response) => response.text())
    assert.doesNotMatch(await previewPage(""), /React deployment resources/)
    assert.match(await previewPage("?ctx.framework=react"), /React deployment resources/)
    const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
    t.after(server.close)
    assert.equal((await fetch(server.url + "missing/")).status, 404)
    const markdownResponse = (query: string, route = "guide/setup/") =>
      fetch(server.url + route + query, { headers: { accept: "text/markdown" } })
    const delivered = await markdownResponse("?ctx.framework=react&ctx.database=postgres")
    assert.equal(delivered.status, 200)
    assert.match(delivered.headers.get("content-type")!, /^text\/markdown/)
    assert.equal(await delivered.text(), selected.value.markdown)
    const html = await fetch(server.url + "guide/setup/?ctx.framework=react&ctx.database=postgres")
    assert.equal(html.status, 200)
    const markup = await html.text()
    assert.match(markup, /<h2[^>]*>.*?React on Postgres/s)
    assert.doesNotMatch(markup, /reactsqlitetoken|sharedsetuptoken/)
    const diagnosticsRoute = "guide/deployment/field/diagnostics/"
    assert.equal((await markdownResponse("", diagnosticsRoute)).status, 404)
    assert.equal((await markdownResponse("?ctx.framework=next", diagnosticsRoute)).status, 404)
    assert.match(
      await (
        await markdownResponse("?ctx.framework=next&ctx.database=postgres", diagnosticsRoute)
      ).text(),
      /fielddiagnosticstoken/,
    )
    assert.equal((await markdownResponse("?ctx.framework=angular")).status, 404)
    assert.equal((await markdownResponse("?ctx.framework=react", "guide/native/")).status, 404)
    assert.match(
      await (await markdownResponse("?ctx.framework=next", "guide/native/")).text(),
      /serverassemblytoken/,
    )
    assert.equal(
      await docs.reader.read(identity, undefined, undefined, { framework: "angular" }),
      null,
    )
    const fact = await docs.withContext(context).resolve("section:guide/setup#body")
    assert.equal(fact.status, "exact")
    assert.deepEqual(fact.status === "exact" && fact.value.context, context)
    const direct = await call("docs_read", {
      identity,
      context,
      expectedInventoryRevision: inventoryRevision,
    })
    assert.equal(direct.markdown, selected.value.markdown)
    assert.equal(direct.inventoryRevision, inventoryRevision)
    const answer = await call("docs_context", { query: "aggregate query", context })
    assert.equal(answer.status, "found")
    assert.equal(answer.results.length, 1)
    assert.match(answer.results[0]!.markdown, /reactpostgrestoken/)
    assert.deepEqual(answer.results[0]!.context, context)
    const scopedAnswer = await call("docs_context", { query: "fielddiagnosticstoken", context })
    assert.equal(scopedAnswer.status, "found")
    assert.match(scopedAnswer.results[0]!.markdown, /fielddiagnosticstoken/)
    const excludedAnswer = await call("docs_context", { query: "fielddiagnosticstoken" })
    assert.equal(excludedAnswer.results.length, 0)
    const defaultSearch = await call("docs_search", { query: "aggregate query" })
    assert.equal(defaultSearch.results.length, 1)
    assert.match(defaultSearch.results[0]!.snippet, /sharedsetuptoken/)
    const nextSearch = await call("docs_search", {
      query: "serverassemblytoken",
      context: { framework: "next" },
    })
    assert.match(nextSearch.results[0]!.route, /\/guide\/native\//)
  },
)

test("editing only alternate prose changes the authored translation digest for the logical edition", () => {
  function document(markdown: string): Document {
    return {
      key: "guide/orchard",
      identity: { scope: "guide", id: "orchard", dimensions: {} },
      route: "/guide/orchard/",
      title: "Orchard",
      mode: "markdown",
      sections: [{ id: "body", artifacts: [{ markdown, html: "", provenance: [] }] }],
      provenance: [],
      omitted: [],
    }
  }
  const baseline = document("Baseline content")
  const native = (text: string): Document => ({
    ...baseline,
    contextDefaults: { style: "default" },
    contextVariants: [{ context: { style: "alternate" }, document: document(text) }],
  })
  function authored(source: Document, context = {}) {
    const { index, diagnostics } = buildSemanticIndex([source], {
      digest: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    })
    assert.deepEqual(diagnostics, [])
    const selected = createSemanticReader(index).resolve("document:guide/orchard", context)
    assert.equal(selected.status, "exact")
    return (selected.value.data as { authored: string }).authored
  }
  const before = native("Old instructions")
  const after = native("New instructions")
  assert.equal(authored(before), authored(before, { style: "alternate" }))
  assert.equal(authored(after), authored(after, { style: "default" }))
  assert.notEqual(authored(after), authored(before))
})
