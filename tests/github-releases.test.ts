import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import test from "node:test"
import { openPinnedReader, createSemanticLoader } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/src/operations.ts"

test("offline GitHub releases publish Markdown with stable numeric identities and pinned upstream evidence", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/github-releases-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    join(root, "docs.config.ts"),
    [
      'import {defineCollection} from "@docs-sdk-dev/core/authoring"',
      'import {githubReleases} from "@docs-sdk-dev/core/sources"',
      'export default {collections:[defineCollection({id:"releases",from:githubReleases({file:"github.json"})})]}',
    ].join("\n"),
  )
  const release = {
    id: 42,
    tag_name: "v1",
    name: "First release",
    draft: false,
    prerelease: true,
    html_url: "https://github.com/example/sdk/releases/tag/v1",
    published_at: "2026-12-01T14:00:00Z",
    body: "## Changes\n\nOffline **release notes**.",
  }
  const rows = [release, { ...release, id: 43, draft: true }]
  const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex")
  async function publish() {
    const snapshot = JSON.stringify(rows)
    await writeFile(join(root, "github.json"), snapshot)
    const result = await buildSite(root)
    const pinned = await openPinnedReader(result.inventoryRevision, {
      sha256,
      readBytes: (path) => readFile(join(root, result.directory, path)),
    })
    const facts = createSemanticLoader(pinned.manifest.semantic!, pinned.readText)
    assert.deepEqual(
      pinned.manifest.documents.map((page) => page.route),
      ["/releases/42/"],
    )
    assert.equal((await facts.resolve("release:releases/43", {})).status, "not-found")
    const fact = await facts.resolve("release:releases/42", {})
    assert.ok(
      fact.status === "exact" &&
        fact.value.provenance.some(
          (p) =>
            p.symbol === "42" &&
            p.source === "github.json" &&
            p.revision === sha256(Buffer.from(snapshot)),
        ),
    )
    assert.ok(
      (await facts.relations("section:releases/42#body", { type: "derivedFrom" })).some(
        (r) => r.target === "release:releases/42",
      ),
    )
    return pinned.reader.read({ scope: "releases", id: "42" })
  }
  assert.match((await publish())!.markdown, /Offline \*\*release notes\*\*/)
  release.name = "Renamed"
  release.tag_name = "v1.0"
  release.body = "Updated changelog."
  assert.match((await publish())!.markdown, /Updated changelog/)
  rows.push({ ...release })
  await assert.rejects(publish(), { code: "DOCS_SOURCE_INVALID" })
})
