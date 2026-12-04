import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createHelpPortal } from "../examples/fumadocs/src/help.ts"

test("Fumadocs owns navigation while Docs SDK composes help from the resolved page", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-sdk-fumadocs-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const original = await readFile("tests/fixtures/fumadocs/content/docs/faq.md", "utf8")
  const file = join(directory, "faq.md")
  await writeFile(file, original)
  const slugs = ["support", "licensing"]
  const portal = await createHelpPortal(file)
  const live = portal.readHelp(slugs)!
  assert.equal(live.url, "/handbook/support/licensing")
  assert.equal(live.title, "FAQ: common questions")
  assert.match(live.markdown, /MIT license/)
  assert.match(live.markdown, /Contact the support team/)
  assert.equal(portal.readHelp(["missing"]), undefined)
  assert.equal(portal.source.getPage(slugs)?.data.markdown, original)
  assert.match(JSON.stringify(portal.source.getPageTree()), /\/handbook\/support\/licensing/)
  assert.equal(await readFile(file, "utf8"), original)
  await writeFile(file, original.replace("MIT", "ISC"))
  assert.match((await createHelpPortal(file)).readHelp(slugs)!.markdown, /ISC license/)
  assert.match(JSON.stringify(live.release), /MIT license/)
})

test("an existing Fumadocs MDX source supplies portable help through a host alias", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "docs-sdk-fumadocs-mdx-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const file = join(directory, "licensing.mdx")
  const source =
    '# Licensing\n\n<SupportNote title="Renewal">\n\nKeep the **receipt**.\n\n</SupportNote>\n'
  await writeFile(file, source)
  const portal = await createHelpPortal(file)
  const help = portal.readHelp(["support", "licensing"])!
  assert.equal(help.url, "/handbook/support/licensing")
  assert.match(help.markdown, /Renewal[\s\S]*receipt/)
  assert.doesNotMatch(help.markdown, /SupportNote/)
  assert.equal(portal.source.getPage(["support", "licensing"])?.data.markdown, source)
  const { parseContentMdx } = await import("@docs-sdk-dev/core/content")
  const parsed = parseContentMdx(source, { file, aliases: new Map([["SupportNote", "Callout"]]) })
  assert.deepEqual(
    parsed.losses.map((item) => [item.source, item.line, item.severity]),
    [[file, 3, "info"]],
  )
  assert.deepEqual(help.losses, parsed.losses)
  assert.deepEqual(help.release.content.losses, parsed.losses)
  const { start, end } = parsed.ranges[1]!
  assert.equal(
    source.slice(start, end),
    source.slice(source.indexOf("<"), source.lastIndexOf(">") + 1),
  )
  assert.throws(() => parseContentMdx("# Help\n\n{run()}\n", { file }), {
    code: "DOCS_PROJECTION_MISSING",
    location: { source: file, section: undefined, line: 3 },
  })
})

test("a Fumadocs catalogue reports missing pages, changed provider facts and removed references without building a Site", async (t) => {
  const { auditCatalog } = await import("../examples/fumadocs/src/coverage.ts")
  const dir = await mkdtemp(join(tmpdir(), "docs-sdk-fumadocs-audit-"))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const spec = "apps/playground/content/api/components.openapi.json"
  const page = join(dir, "catalog.md")
  const original = await readFile("examples/fumadocs/content/components.md", "utf8")
  await writeFile(page, original)
  const report = await auditCatalog(spec, page)
  const listed = report.find((row) => row.subject === "api:catalog/listComponents")!
  assert.equal(listed.status, "documented")
  if (listed.status !== "documented") throw new Error("Missing documented source")
  assert.deepEqual(listed.citations, [
    { route: "/handbook/catalog/components", status: "unpinned" },
  ])
  assert.equal(report.filter((row) => row.status === "missing").length, 2)
  const pinned = original.replace(
    "  - api:catalog/listComponents",
    "  - object: api:catalog/listComponents\n    pin: {variant: api:catalog/listComponents, domain: variant, version: 1, revision: " +
      listed.revision +
      "}\n  - api:catalog/removed",
  )
  await writeFile(page, pinned)
  const current = (await auditCatalog(spec, page))[0]!
  assert.ok(current.status === "documented" && current.citations[0]?.status === "current")
  await writeFile(page, pinned.replace(listed.revision, "older"))
  const after = await auditCatalog(spec, page)
  const stale = after[0]!
  assert.ok(stale.status === "documented" && stale.citations[0]?.status === "stale")
  assert.deepEqual(
    after.find((row) => row.subject === "api:catalog/removed"),
    {
      subject: "api:catalog/removed",
      expected: false,
      status: "not-found",
      resolution: { status: "not-found" },
      citations: [{ route: "/handbook/catalog/components" }],
    },
  )
})
