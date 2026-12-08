import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { applyNavigation, previewNavigation } from "../packages/cli/src/navigation-edit.ts"
import { digest } from "../packages/node/src/project.ts"
import { execute } from "../packages/cli/src/operations.ts"

test("review and apply nested navigation without project code, preserving titles, bytes and repeatability", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-navigation-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const dir = join(root, "content/pages/guide"),
    file = "content/pages/guide/_meta.json"
  await mkdir(join(dir, "nested"), { recursive: true })
  await writeFile(join(root, "docs.config.ts"), 'throw new Error("Project code evaluated")')
  const original = '{\r\n  "title": {"fr":"Guides"},\r\n  "pages": [ "a", "nested" ]\r\n}\r\n'
  await writeFile(join(root, file), original)
  for (const id of ["a", "b", "nested/c"]) await writeFile(join(dir, id + ".md"), "# " + id)
  const request = { file, pages: ["b", "nested"] }
  const preview = await previewNavigation(root, request)
  const paths = (names: string[]) => names.map((id) => "content/pages/guide/" + id + ".md")
  assert.deepEqual(preview.before, paths(["a", "nested/c", "b"]))
  assert.deepEqual(preview.after, paths(["b", "nested/c", "a"]))
  assert.equal(await readFile(join(root, file), "utf8"), original)
  const reviewed = {
    ...request,
    candidateRevision: preview.candidateRevision,
    expectedSnapshot: preview.snapshot,
    review: preview.review,
  }
  assert.equal(
    (await execute(root, { operation: "navigation.apply", input: reviewed }, ["read"], false))
      .status,
    "denied",
  )
  await writeFile(join(dir, "b.md"), "# Changed")
  await assert.rejects(applyNavigation(root, reviewed), { code: "DOCS_PLAN_STALE" })
  const fresh = await previewNavigation(root, request)
  const next = { ...reviewed, expectedSnapshot: fresh.snapshot, review: fresh.review }
  await assert.rejects(applyNavigation(root, { ...next, review: preview.review }), {
    code: "DOCS_WRITE_CONFLICT",
  })
  assert.equal(await readFile(join(root, file), "utf8"), original)
  assert.equal(
    (await execute(root, { operation: "navigation.apply", input: next }, ["write"], false)).status,
    "ok",
  )
  assert.equal((await applyNavigation(root, next)).status, "already_current")
  const updated = await readFile(join(root, file), "utf8")
  assert.match(updated, /"title": \{"fr":"Guides"\},\r\n/)
  assert.deepEqual(JSON.parse(updated).pages, ["b", "nested"])
  await writeFile(join(dir, "b.md"), "---\norder: [\n---\n# Invalid")
  await assert.rejects(previewNavigation(root, request), { code: "DOCS_PAGE_INVALID" })
  assert.deepEqual(
    (await execute(root, { operation: "navigation.apply", input: next }, ["write"], false)).result,
    { status: "already_current", sourceApplied: false },
  )
  const alternative = {
    ...next,
    pages: ["nested", "b"],
    candidateRevision: digest(updated.replace('"b", "nested"', '"nested", "b"')),
  }
  await assert.rejects(applyNavigation(root, alternative), { code: "DOCS_PLAN_STALE" })
  assert.equal(await readFile(join(root, file), "utf8"), updated)
  await writeFile(join(dir, "b.md"), "# Changed")
  await assert.rejects(previewNavigation(root, { file, pages: ["missing"] }), {
    code: "DOCS_PAGE_INVALID",
  })
  await assert.rejects(previewNavigation(root, { file: "package.json", pages: [] }), {
    code: "DOCS_PAGE_INVALID",
  })
})

test("typed and JSON metadata share folder order, conflict diagnostics and local write ownership", async (t) => {
  const { capture, pageTitles } = await import("../packages/node/src/project.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-meta-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const folder = "content/pages/guide"
  const file = folder + "/meta.json"
  const nested = folder + "/nested/meta.ts"
  await mkdir(join(root, folder, "nested"), { recursive: true })
  for (const name of ["alpha", "beta", "nested/one", "nested/two"])
    await writeFile(join(root, folder, name + ".md"), "# " + name)
  await writeFile(
    join(root, file),
    JSON.stringify({ title: "Guide", pages: ["nested", "...", "alpha"] }),
  )
  const metadata =
    'import {defineMeta as folder} from "@docs-sdk-dev/site/config";\nexport default folder({title:"Nested", pages:["two","one"]} as const)'
  await writeFile(join(root, nested), metadata)
  const snapshot = await capture(root)
  assert.equal(pageTitles(snapshot)["guide/nested"], "Nested")
  const request = { file, pages: ["alpha", "...", "nested"] }
  const preview = await previewNavigation(root, request)
  assert.deepEqual(
    preview.before.map((path) => path.slice(folder.length + 1)),
    ["nested/two.md", "nested/one.md", "beta.md", "alpha.md"],
  )
  await writeFile(join(root, nested), metadata.replace("Nested", "Updated"))
  assert.equal(pageTitles(snapshot)["guide/nested"], "Nested")
  assert.equal(pageTitles(await capture(root))["guide/nested"], "Updated")
  await assert.rejects(
    applyNavigation(root, {
      ...request,
      expectedSnapshot: preview.snapshot,
      candidateRevision: preview.candidateRevision,
    }),
    { code: "DOCS_PLAN_STALE" },
  )
  const fresh = await previewNavigation(root, request)
  await applyNavigation(root, {
    ...request,
    expectedSnapshot: fresh.snapshot,
    candidateRevision: fresh.candidateRevision,
  })
  await assert.rejects(previewNavigation(root, { file: nested, pages: ["one"] }), {
    code: "DOCS_PAGE_INVALID",
  })
  await writeFile(join(root, folder, "_meta.json"), "{}")
  await assert.rejects(previewNavigation(root, request), /Conflicting folder metadata/)
  await rm(join(root, folder, "_meta.json"))
  await writeFile(join(root, nested), 'throw Error("executed"); export default {}')
  await assert.rejects(previewNavigation(root, request), /Expected a default metadata declaration/)
})

test("navigation reviews typed source without executing page code", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-typed-navigation-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const folder = "content/pages/guide"
  const file = folder + "/_meta.json"
  await mkdir(join(root, folder), { recursive: true })
  await writeFile(join(root, file), '{"pages":["alpha","beta"]}')
  await writeFile(join(root, folder, "alpha.md"), "# Alpha")
  await writeFile(
    join(root, folder, "beta.tsx"),
    'throw Error("Native page code ran"); export const meta = { title: "Beta" }; export default () => <main />',
  )
  const preview = await previewNavigation(root, { file, pages: ["beta", "alpha"] })
  assert.deepEqual(preview.before, [folder + "/alpha.md", folder + "/beta.tsx"])
  assert.deepEqual(preview.after, [folder + "/beta.tsx", folder + "/alpha.md"])
})
