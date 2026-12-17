import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, mkdir, readFile, readlink, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { canonicalJson } from "@docs-sdk-dev/core"
import { digest } from "../packages/node/src/project.ts"
import { sealArtifacts } from "../packages/node/src/artifacts.ts"
import { rollbackPublication } from "../packages/node/src/publications.ts"

test("rollback requires a canonical source map receipt including numeric filenames and Git pages", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-legacy-publication-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const buildRevision = digest("legacy build")
  const inputs = [
    ".editorconfig",
    "01",
    "1-leading/file",
    "10",
    "2",
    "public/logo.png",
    "content/pages/upstream/intro.md",
  ].map((path) => [path, digest(path)] as const)
  const revision = digest(JSON.stringify(inputs))
  const directory = join(root, "dist/revisions", buildRevision)
  await mkdir(directory, { recursive: true })
  await writeFile(
    join(directory, "manifest.json"),
    JSON.stringify({ buildRevision, snapshot: { schemaVersion: 1, revision, roles: {} } }),
  )
  let inventory = await sealArtifacts(directory, buildRevision)
  const records = join(root, ".docs-sdk/publications")
  await mkdir(records, { recursive: true })
  const record = {
    schemaVersion: 1,
    buildRevision,
    revision,
    inventoryRevision: inventory.revision,
    files: Object.fromEntries(inputs),
  }
  const path = join(records, buildRevision + ".json")
  const current = digest("current")
  await mkdir(join(root, "dist/revisions", current))
  await writeFile(join(root, "dist/revisions", current, "index.html"), "Current edition")
  await symlink("revisions/" + current, join(root, "dist/site"), "dir")
  const request = { revision: buildRevision, expectedCurrent: current }
  await writeFile(path, JSON.stringify(record))
  await assert.rejects(rollbackPublication(root, request), { code: "DOCS_PUBLICATION_INVALID" })
  assert.equal(await readlink(join(root, "dist/site")), "revisions/" + current)
  await writeFile(
    join(directory, "manifest.json"),
    JSON.stringify({
      buildRevision,
      snapshot: {
        schemaVersion: 1,
        revision,
        sourceMapRevision: digest(canonicalJson(record.files)),
        roles: {},
      },
    }),
  )
  await rm(join(directory, "artifacts.json"))
  inventory = await sealArtifacts(directory, buildRevision)
  record.inventoryRevision = inventory.revision
  await writeFile(
    path,
    JSON.stringify({
      ...record,
      files: { ...record.files, "public/logo.png": digest("different") },
    }),
  )
  await assert.rejects(rollbackPublication(root, request), { code: "DOCS_PUBLICATION_INVALID" })
  assert.equal(await readlink(join(root, "dist/site")), "revisions/" + current)
  assert.equal(await readFile(join(root, "dist/site/index.html"), "utf8"), "Current edition")
  await writeFile(path, JSON.stringify(record))
  assert.equal((await rollbackPublication(root, request)).alreadyCurrent, false)
  assert.equal((await rollbackPublication(root, request)).alreadyCurrent, true)
})
