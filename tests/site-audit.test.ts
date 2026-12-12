import assert from "node:assert/strict"
import test from "node:test"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite, execute, operations } from "../packages/cli/src/operations.ts"

test("site audit verifies captured HTML, reports the editable source and clears a repaired metadata gap", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(join(directory, "audit-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  const file = "content/pages/guide/start.md"
  await writeFile(join(root, file), "# Start\n\nBuild an example.")
  await mkdir(join(root, "site"))
  const theme = join(root, "site/theme.tsx")
  await writeFile(
    theme,
    'export default {Footer: () => <footer><a href="/missing/">More</a></footer>}',
  )
  const operation = operations.find((item) => item.id === "docs.audit")!
  const report = async () => {
    const result = await buildSite(root)
    const audit = (await operation.run(
      { site: true, expectedInventoryRevision: result.inventoryRevision } as never,
      { root },
    )) as {
      status: string
      diagnostics: { code: string; location: { source: string } }[]
      site: { matchesWorkingSnapshot: boolean }
    }
    assert.ok(audit.site.matchesWorkingSnapshot)
    return audit
  }
  const before = await report()
  assert.equal(before.status, "fail")
  assert.ok(before.diagnostics.some((item) => item.code === "DOCS_SITE_LINK"))
  assert.ok(
    before.diagnostics.some(
      (item) => item.code === "DOCS_SITE_CANONICAL" && item.location.source === file,
    ),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    'export default {site:{url:"https://garden.example"}}',
  )
  await writeFile(
    theme,
    'export default {Footer: () => <footer><a href="/guide/start/">More</a></footer>}',
  )
  const after = await report()
  assert.equal(after.status, "pass")
  assert.ok(!after.diagnostics.some((item) => item.code.startsWith("DOCS_SITE_CANONICAL")))
  assert.equal(await readFile(join(root, file), "utf8"), "# Start\n\nBuild an example.")
})

test("a source edit closes a retrieval gap against the same pinned dataset and answer submission", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/eval-gap-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await mkdir(join(root, "content/evals"), { recursive: true })
  const page = join(root, "content/pages/guide/start.md")
  const section = "section:guide/start#body"
  await writeFile(
    join(root, "docs.config.ts"),
    'export default { dimensions: { season: { kind: "preference", values: ["summer", "winter"], default: "summer" } } }',
  )
  const header = "---\nwhen: { season: summer }\n---\n# Start\n\n"
  await writeFile(page, header + "Summer chores.")
  await writeFile(
    join(root, "content/evals/retrieval.json"),
    JSON.stringify({
      schemaVersion: 1,
      questions: [
        {
          id: "water",
          question: "orchard irrigation",
          expect: { section, answer: { contains: ["fortnightly"], citations: [section] } },
        },
      ],
    }),
  )
  await writeFile(
    join(root, "answers.json"),
    JSON.stringify({
      producer: "fixture",
      version: "1",
      answers: { water: { text: "Water fortnightly.", citations: [section] } },
    }),
  )
  const operation = operations.find((item) => item.id === "docs.eval")!
  const evaluate = async (expectedDatasetRevision?: string) => {
    await buildSite(root)
    return (await operation.run(
      {
        threshold: 1,
        answers: "answers.json",
        suggestions: true,
        expectedDatasetRevision,
      } as never,
      { root },
    )) as {
      status: string
      gaps: { id: string }[]
      answers: { passed: number }
      datasetRevision: string
      answersRevision: string
      indexRevision: string
    }
  }
  const first = await evaluate()
  assert.equal(first.status, "fail")
  assert.deepEqual(
    first.gaps.map((item) => item.id),
    ["water"],
  )
  await writeFile(page, header + "Schedule orchard irrigation fortnightly.")
  const second = await evaluate(first.datasetRevision)
  assert.equal(second.status, "pass")
  assert.deepEqual(second.gaps, [])
  assert.equal(second.answers.passed, 1)
  assert.equal(second.answersRevision, first.answersRevision)
  assert.notEqual(second.indexRevision, first.indexRevision)
  // A page-level condition by itself must use the same default in all three operations.
  const query = "orchard irrigation"
  for (const operation of ["docs.search", "docs.context"]) {
    const output = await execute(root, { operation, input: { query } }, ["read"])
    assert.equal(output.status, "ok")
    assert.partialDeepStrictEqual(output.result, {
      indexRevision: second.indexRevision,
      results: [{ section }],
    })
  }
  const hidden = await execute(
    root,
    { operation: "docs.search", input: { query, context: { season: "winter" } } },
    ["read"],
  )
  assert.deepEqual((hidden.result as { results: unknown[] }).results, [])
})

test("a custom host audits rendered anchors, sitemap membership and redirect fallback links", async (t) => {
  const { auditSite } = await import("@docs-sdk-dev/cli/audit")
  const { published } = await import("../packages/cli/src/operations.ts")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/quality-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(root, "content/pages/guide/apples.md"),
    "# Apples\n\n## Storage\n\nKeep them cool.",
  )
  await writeFile(
    join(root, "docs.config.ts"),
    'export default { site:{url:"https://garden.example/manual"}, redirects:[{from:"/old/",to:"/guide/apples/"}] }',
  )
  const build = await buildSite(root)
  const release = await published(root, undefined, build.inventoryRevision)
  // These links are emitted by a host after Markdown validation.
  const linked = await auditSite(
    release.manifest,
    async (path) => {
      const html = await release.readText(path)
      if (path !== "guide/apples/index.html") return html
      return html.replace(
        "</body>",
        [
          '<footer><a href="#missing">Missing section</a>',
          '<a href="../pears/">Missing relative page</a>',
          '<a href="https://garden.example/manual/missing/">Missing mounted page</a>',
          '<a href="/manual/old/#storage">Redirect</a>',
          '<a href="./?pm=npm#%73torage">Encoded section</a>',
          '<a href="/manual/manifest.json">Published file</a>',
          '<a href="/app/">Host application</a>',
          '<a rel="help external" href="/manual/account/">Host-managed account</a>',
          '<a href="https://other.example/manual/missing/">External</a></footer></body>',
        ].join("\n"),
      )
    },
    (path) => existsSync(join(release.directory, path)),
  )
  const brokenLinks = linked.findings.filter((finding) => finding.code === "DOCS_SITE_LINK")
  assert.equal(linked.status, "findings")
  assert.equal(brokenLinks.length, 3, brokenLinks.map((finding) => finding.message).join("\n"))
  for (const link of ["../pears/", "#missing", "https://garden.example/manual/missing/"])
    assert.ok(
      brokenLinks.some((finding) => finding.message.includes(link)),
      link,
    )
  for (const finding of brokenLinks) {
    assert.equal(finding.detail.artifact, "guide/apples/index.html")
    assert.ok("line" in finding.detail && finding.detail.line)
  }
  const inspect = async (broken: boolean) =>
    auditSite(
      release.manifest,
      async (path) => {
        const bytes = await release.readText(path)
        if (!broken) return bytes
        if (path === "sitemap.xml") return bytes.replaceAll("/guide/apples/", "/guide/pears/")
        if (path === "old/index.html") return bytes.replaceAll("/guide/apples/", "/guide/pears/")
        return bytes.replaceAll('id="storage"', 'id="somewhere-else"')
      },
      () => true,
    )
  const tested = [
    "DOCS_SITE_ANCHOR",
    "DOCS_SITE_SITEMAP_URL",
    "DOCS_SITE_SITEMAP_UNEXPECTED_URL",
    "DOCS_SITE_REDIRECT",
  ]
  assert.deepEqual(
    (await inspect(false)).findings.filter((row) => tested.includes(row.code)),
    [],
  )
  assert.deepEqual(
    (await inspect(true)).findings
      .filter((row) => tested.includes(row.code))
      .map((row) => row.code)
      .sort(),
    tested.sort(),
  )
})
