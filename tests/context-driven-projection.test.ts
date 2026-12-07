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
    export default {
      dimensions: {
        framework: {kind: "preference", values: ["solid", "react", "next"], default: "solid"}
      }
    }
  `,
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
      export default defineCollection({
        scope: "releases",
        from: inlineSource([{ id: "current", title: "Current release", data: {} }]),
        template: {
          id: "release", source: "content/releases/item.collection.ts",
          sections: [
            { id: "shared", title: "Shared", build: () => ({ markdown: "Shared release information." }) },
            { id: "server", title: "Server setup", when: { framework: "next" },
              build: () => ({ markdown: "Release-only section marker." }) },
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
    async function call(name: string, args: Record<string, unknown>) {
      const message = await client.handle({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      })
      assert.ok(message && "result" in message)
      const result = message.result as { isError?: boolean; content: { text: string }[] }
      assert.ok(!result.isError, JSON.stringify(result.content))
      return JSON.parse(result.content[0]!.text)
    }
    const preview = await servePreview(root, { host: "127.0.0.1", port: 0 })
    t.after(preview.close)
    const previewPage = (query: string) =>
      fetch(preview.url + "guide/navigation-only/" + query).then((response) => response.text())
    assert.doesNotMatch(await previewPage(""), /React deployment resources/)
    assert.match(await previewPage("?ctx.framework=react"), /React deployment resources/)
    const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
    t.after(server.close)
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
    assert.match(answer.results[0].markdown, /reactpostgrestoken/)
    assert.deepEqual(answer.results[0].context, context)
    const defaultSearch = await call("docs_search", { query: "aggregate query" })
    assert.equal(defaultSearch.results.length, 1)
    assert.match(defaultSearch.results[0].snippet, /sharedsetuptoken/)
    const nextSearch = await call("docs_search", {
      query: "serverassemblytoken",
      context: { framework: "next" },
    })
    assert.match(nextSearch.results[0].route, /\/guide\/native\//)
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
