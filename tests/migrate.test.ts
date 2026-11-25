import test from "node:test"
import assert from "node:assert/strict"
import { inspectMdx } from "@docs-sdk-dev/core"
import { migrateFumadocs } from "../packages/cli/src/migrate.ts"

const source = "tests/fixtures/fumadocs/content/docs"

test("inspectMdx lists constructs with original lines and the projection rule", () => {
  const constructs = inspectMdx("import { X } from \"x\"\n\n<Callout>\nOk.\n</Callout>\n\n<Callout type=\"warn\">\nNo.\n</Callout>\n\n{1 + 1}\n", { lineOffset: 4 })
  assert.deepEqual(constructs.map(item => [item.kind, item.name, item.line, item.supported]), [
    ["esm", "import { X } from \"x\"", 5, false], ["jsx", "Callout", 7, true], ["jsx", "Callout", 11, false], ["expression", "1 + 1", 15, false],
  ])
})

test("a Fumadocs folder compiles to pages in navigation order with routes, groups and redirects", async () => {
  const plan = await migrateFumadocs(process.cwd(), { source })
  assert.deepEqual(plan.pages.map(page => [page.group, `${page.scope}/${page.id}`, page.title, page.oldUrl, page.route, page.bodyLine]), [
    ["Docs", "docs/index", "Introduction", "/docs", "/docs/index/", 5],
    ["Guides", "docs/guides/install", "Installation", "/docs/guides/install", "/docs/guides/install/", 5],
    ["Guides", "docs/guides/theming", "Theming", "/docs/guides/theming", "/docs/guides/theming/", 4],
    ["Guides", "docs/changelog", "Changelog", "/docs/changelog", "/docs/changelog/", 5],
    ["Guides", "docs/faq", "FAQ: common questions", "/docs/faq", "/docs/faq/", 4],
  ], "meta.json order, the separator applying to what follows it, and ...rest alphabetically")
  assert.deepEqual(plan.redirects, [{ from: "/docs", to: "/docs/index/" }])
  assert.deepEqual(plan.summary, { pages: 5, ready: 3, needsWork: 2, errors: 8, warnings: 2 })
})

test("everything that does not carry over is a located diagnostic", async () => {
  const plan = await migrateFumadocs(process.cwd(), { source })
  const at = (code: string) => plan.diagnostics.filter(item => item.code === code)
    .map(item => `${item.source.slice(source.length + 1)}${item.line ? `:${item.line}` : ""}`)
  assert.deepEqual(at("MIGRATE_MDX"), ["guides/install.mdx:5", "guides/install.mdx:9", "guides/install.mdx:10", "guides/install.mdx:11",
    "guides/install.mdx:14", "guides/theming.mdx:5", "guides/theming.mdx:6", "guides/theming.mdx:7"])
  assert.deepEqual(at("MIGRATE_FRONTMATTER"), ["changelog.mdx:3"])
  assert.deepEqual(at("MIGRATE_LINK"), ["changelog.mdx:6"])
  assert.match(plan.diagnostics.find(item => item.code === "MIGRATE_LINK")!.message, /guides\/install\.mdx/)
  assert.match(plan.diagnostics.find(item => item.line === 14)!.message, /<Callout> has no Docs SDK projection/,
    "a Callout with attributes is not the supported form")
  assert.ok(plan.diagnostics.every((item, index, list) => index === 0
    || ["error", "warning", "info"].indexOf(list[index - 1]!.severity) <= ["error", "warning", "info"].indexOf(item.severity)), "errors first")
})

test("inputs outside the project or with invalid scopes are refused", async () => {
  await assert.rejects(migrateFumadocs(process.cwd(), { source: ".." }), { code: "DOCS_OPERATION_INPUT" })
  await assert.rejects(migrateFumadocs(process.cwd(), { source: "missing/docs" }), { code: "DOCS_SOURCE_MISSING" })
  await assert.rejects(migrateFumadocs(process.cwd(), { source, scope: "Bad Scope" }), { code: "DOCS_OPERATION_INPUT" })
})

test("excluded meta.json items are skipped without an unlisted warning", async () => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { join, relative } = await import("node:path")
  await mkdir(".docs-sdk", { recursive: true })
  const folder = await mkdtemp(join(process.cwd(), ".docs-sdk/migrate-"))
  try {
    await writeFile(join(folder, "meta.json"), JSON.stringify({ pages: ["a", "!b"] }))
    await writeFile(join(folder, "a.md"), "---\ntitle: A\n---\n\nKept.\n")
    await writeFile(join(folder, "b.md"), "---\ntitle: B\n---\n\nHidden.\n")
    const plan = await migrateFumadocs(process.cwd(), { source: relative(process.cwd(), folder) })
    assert.deepEqual(plan.pages.map(page => page.id), ["a"])
    assert.deepEqual(plan.diagnostics, [])
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})
