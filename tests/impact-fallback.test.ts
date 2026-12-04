import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { publish } from "../packages/cli/src/web.ts"
import { impact } from "../packages/cli/src/impact.ts"

test("impact reports added files, and falls back to file attribution, saying why, when the project does not compile", async () => {
  const source = process.cwd()
  await mkdir(resolve(source, ".docs-sdk"), { recursive: true })
  const fixture = await mkdtemp(resolve(source, ".docs-sdk/impact-"))
  try {
    await copyPlayground(fixture)
    await symlink(resolve(source, "node_modules"), resolve(fixture, "node_modules"), "dir")
    const snapshot = await capture(fixture)
    const definition = await loadProject(fixture, snapshot)
    await publish(fixture, snapshot, await project(snapshot, definition).compile(), {
      site: definition.site,
      redirects: definition.redirects,
    })
    assert.deepEqual((await impact(fixture)).changes, [], "nothing changed since the build")

    // A file nothing reads is reported as added, and changes no facts.
    await writeFile(resolve(fixture, "content/_notes/unused.md"), "Not referenced yet.\n")
    const added = await impact(fixture)
    assert.deepEqual(
      [added.mode, added.changes],
      [
        "semantic",
        [{ path: "content/_notes/unused.md", change: "added", attribution: "no-semantic-change" }],
      ],
    )
    assert.deepEqual(added.documents, [])

    // A broken template config stops compilation; impact still answers, by file, and says why.
    const config = resolve(fixture, "content/templates/components.json")
    await writeFile(config, `${await readFile(config, "utf8")}{`)
    const broken = await impact(fixture)
    assert.equal(broken.mode, "files")
    const fallback = (broken as { fallback?: { reason: string; diagnostic: { code: string } } })
      .fallback
    assert.match(fallback?.reason ?? "", /does not compile, so impact is attributed by file/)
    assert.equal(fallback?.diagnostic.code, "DOCS_TEMPLATE_INVALID_CONFIG")
    assert.ok(
      broken.changes.some(
        (change) =>
          change.path === "content/templates/components.json" && change.change === "modified",
      ),
    )
    assert.ok(
      broken.documents.length > 0,
      "file attribution still names the pages the changed template config feeds",
    )
  } finally {
    await rm(fixture, { recursive: true, force: true })
  }
})

test("public asset additions, binary edits and removals reach local and cross-publication impact", async (t) => {
  const { buildSite } = await import("../packages/cli/src/operations.ts")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/public-impact-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await mkdir(resolve(root, "public"))
  await writeFile(
    resolve(root, "docs.config.ts"),
    "export const collections = () => ({})\nexport default { collections: Object.values(collections()) }\n",
  )
  await writeFile(resolve(root, "content/pages/guide/start.md"), "# Start")
  await writeFile(resolve(root, "public/edited.bin"), Buffer.from([255, 1]))
  await writeFile(resolve(root, "public/removed.txt"), "retired")
  await buildSite(root)
  const baseline = resolve(root, ".docs-sdk/comparison")
  await cp(resolve(root, "dist/site"), baseline, { recursive: true, dereference: true })
  await writeFile(resolve(root, "public/new.bin"), Buffer.from([255, 2]))
  for (const options of [{}, { mode: "files" as const }, { against: baseline }]) {
    const report = await impact(root, options)
    assert.equal(
      report.recommendation,
      report.mode === "files" ? "rebuild-affected" : "rebuild-all",
    )
    assert.deepEqual(
      report.changes.map((row) => [row.path, row.change, row.attribution]),
      [["public/new.bin", "added", "projection"]],
    )
  }
  await writeFile(resolve(root, "public/edited.bin"), Buffer.from([254, 1]))
  await rm(resolve(root, "public/removed.txt"))
  for (const legacy of [false, true]) {
    if (legacy) await rm(resolve(baseline, "artifacts.json"))
    const report = await impact(root, { against: baseline })
    assert.deepEqual(
      report.changes.map((row) => [row.path, row.change]),
      [
        ["public/edited.bin", "modified"],
        ["public/new.bin", "added"],
        ["public/removed.txt", "removed"],
      ],
    )
  }
})
