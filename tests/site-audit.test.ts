import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { buildSite, operations } from "../packages/cli/src/operations.ts"

test("site audit verifies captured HTML, reports the editable source and clears a repaired metadata gap", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(join(directory, "audit-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  const file = "content/pages/guide/start.md"
  await writeFile(join(root, file), "# Start\n\nBuild an example.")
  const operation = operations.find((item) => item.id === "docs.audit")!
  const report = async () => {
    const result = await buildSite(root)
    const audit = (await operation.run(
      { site: true, expectedInventoryRevision: result.inventoryRevision } as never,
      { root },
    )) as {
      diagnostics: { code: string; location: { source: string } }[]
      site: { matchesWorkingSnapshot: boolean }
    }
    assert.ok(audit.site.matchesWorkingSnapshot)
    return audit
  }
  const before = await report()
  assert.ok(
    before.diagnostics.some(
      (item) => item.code === "DOCS_SITE_CANONICAL" && item.location.source === file,
    ),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    'export default {site:{url:"https://garden.example"}}',
  )
  assert.ok(
    !(await report()).diagnostics.some((item) => item.code.startsWith("DOCS_SITE_CANONICAL")),
  )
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
  await writeFile(page, "# Start\n\nSummer chores.")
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
  await writeFile(page, "# Start\n\nSchedule orchard irrigation fortnightly.")
  const second = await evaluate(first.datasetRevision)
  assert.equal(second.status, "pass")
  assert.deepEqual(second.gaps, [])
  assert.equal(second.answers.passed, 1)
  assert.equal(second.answersRevision, first.answersRevision)
  assert.notEqual(second.indexRevision, first.indexRevision)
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
