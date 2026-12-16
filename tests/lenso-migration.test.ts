import { test } from "node:test"
import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import type { Manifest } from "@docs-sdk-dev/reader"
import { prepareLensoMigration } from "../packages/cli/src/lenso-migration.ts"

type MigrationReply = {
  summary: { ready: number }
  skipped: { file: string }[]
  diagnostics: { line: number; message: string }[]
  planRevision: string
  status: string
  files: { text: string }[]
  pages: unknown[]
}

const run = promisify(execFile)
const cli = resolve("packages/cli/dist/cli.js")
const fixture = resolve("tests/fixtures/lenso-legacy")
const command = async (root: string, ...args: string[]) =>
  JSON.parse(
    (await run(process.execPath, [cli, "--root", root, ...args], { maxBuffer: 8_000_000 })).stdout,
  ) as MigrationReply

test("a reviewed Lenso migration preserves four actual editions, heading fragments, locale text and upstream plugin locations", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-lenso-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const legacy = join(root, "legacy")
  await cp(fixture, legacy, { recursive: true })
  await cp(join(legacy, "docs.config.ts.txt"), join(legacy, "docs.config.ts"))
  await mkdir(join(legacy, "dist/_docs"), { recursive: true })
  await cp(join(legacy, "published-pages.json"), join(legacy, "dist/_docs/manifest.json"))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const options = [
    "migrate",
    "lenso",
    "legacy",
    "--scope",
    "examples/cli",
    "--source-base",
    "https://old.example.test",
  ]
  const preview = await command(root, ...options, "--preview")
  assert.equal(preview.summary.ready, 4)
  assert.deepEqual(preview.skipped, [])
  for (const [line, label] of [
    [29, "exampleComponents"],
    [79, "openapi"],
  ] as const)
    assert.ok(
      preview.diagnostics.some(
        (d: { line: number; message: string }) => d.line === line && d.message.includes(label),
      ),
    )
  const pinned = ["--write", "--expected-plan", preview.planRevision]
  assert.equal((await command(root, ...options, ...pinned)).status, "applied")
  assert.equal((await command(root, ...options, ...pinned)).status, "already-current")
  const migrated = join(root, "migrated-lenso")
  await command(migrated, "check")
  await command(migrated, "build")
  const old = JSON.parse(await readFile(join(legacy, "published-pages.json"), "utf8")) as {
    pages: {
      id: string
      route: string
      title: string
      dimensions: unknown
      headings: { id: string }[]
    }[]
  }
  const manifest = JSON.parse(
    await readFile(join(migrated, "dist/site/manifest.json"), "utf8"),
  ) as Manifest
  for (const page of old.pages.filter((p: { id: string }) => p.id === "install")) {
    const doc = manifest.documents.find((p: { route: string }) => p.route === page.route)!
    assert.deepEqual(doc.identity, {
      id: "install",
      scope: "examples/cli",
      dimensions: page.dimensions,
    })
    const html = await readFile(join(migrated, "dist/site", page.route, "index.html"), "utf8")
    assert.ok(html.includes(page.title) && html.includes('id="' + page.headings[0].id + '"'))
    assert.ok(html.includes("https://old.example.test/reference/variants/"))
  }
  await writeFile(join(legacy, "docs/examples/cli/unpublished.md"), "# Private draft")
  const changed = await command(root, ...options, "--preview")
  assert.ok(changed.skipped.some((row: { file: string }) => row.file.endsWith("unpublished.md")))
  assert.ok(!changed.files.some((row: { text: string }) => row.text.includes("Private draft")))
  await writeFile(join(legacy, "docs.config.ts"), "export default {title:'New name'}")
  await assert.rejects(command(root, ...options, ...pinned), /DOCS_PLAN_STALE/)
})

test("a literal legacy collection stays editable through one SDK template and unsafe callbacks require manual review", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-lenso-template-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "docs"))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  const config = [
    'import {defineCollection} from "lenso-docs/collections"',
    'const notes=defineCollection({id:"notes",scope:"guides",load:()=>[',
    '{id:"welcome",slug:"start",title:"Bienvenue",dimensions:{locale:"fr"},data:{body:"Le contenu."}},',
    '{id:"welcome",slug:"start",title:"Welcome",dimensions:{locale:"en"},data:{body:"The content."}}',
    "],template:entry=>entry.data.body})",
    'const unsafe=defineCollection({id:"other",scope:"guides",load: () => {throw new Error("do not run")},template:()=>"hidden"})',
    'export default {title:"Notes",collections:[notes,unsafe]}',
  ].join("\n")
  await writeFile(join(root, "docs.config.ts"), config)
  const plan = await command(root, "migrate", "lenso", "--preview")
  assert.equal(plan.pages.length, 2)
  assert.ok(plan.diagnostics.some((d: { line: number }) => d.line === 6))
  await command(root, "migrate", "lenso", "--write", "--expected-plan", plan.planRevision)
  const dest = join(root, "migrated-lenso")
  await command(dest, "check")
  await command(dest, "build")
  for (const [locale, body] of [
    ["fr", "Le contenu."],
    ["en", "The content."],
  ])
    assert.ok(
      (
        await readFile(
          join(dest, "dist/site/guides/locale/" + locale + "/start/index.html"),
          "utf8",
        )
      ).includes(body!),
    )
  assert.equal(
    (await readFile(join(dest, "docs.config.ts"), "utf8")).match(/template: defineTemplate/g)
      ?.length,
    1,
  )
  assert.equal(await readFile(join(root, "docs.config.ts"), "utf8"), config)
  await assert.rejects(prepareLensoMigration(root, { target: "../other" }), /local Lenso checkout/)
})

test("the reported Lenso Book Catalog source can be independently extracted with its external OpenAPI schema", async () => {
  const { extractOpenApi } = await import("../packages/openapi/src/index.ts")
  const { createHash } = await import("node:crypto")
  const seen = new Set<string>()
  const spec = await extractOpenApi(async (path) => {
    seen.add(path)
    const text = await readFile(join(fixture, path), "utf8")
    return { text, revision: createHash("sha256").update(text).digest("hex") }
  }, "openapi/catalog.yaml")
  assert.deepEqual(
    spec.operations.map((op) => op.operationId),
    ["listBooks", "createBook", "getBook"],
  )
  assert.ok(seen.has("openapi/schemas/book.yaml"))
})
