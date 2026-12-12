import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test, { type TestContext } from "node:test"
import { embedPackageDocs } from "@docs-sdk-dev/cli/dependency"
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"

const pkg = { name: "widget", version: "1.0.0", files: ["dist"] }
const guide = "# Use the widget\r\n\r\nRead [configuration](./config.md).\r\n"

async function staged(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "docs-package-guides-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, "package.json"), JSON.stringify(pkg))
  await writeFile(join(directory, "README.md"), guide)
  await writeFile(join(directory, "docs.config.ts"), 'throw new Error("must not load")')
  return directory
}

test("a staged README publishes verbatim with a reproducible pin and no runtime dependency", async (t) => {
  const directory = await staged(t)
  const release = await embedPackageDocs({ directory })
  const repeated = await embedPackageDocs({ directory: await staged(t) })
  assert.equal(release.inventoryRevision, repeated.inventoryRevision)
  const manifest: unknown = JSON.parse(await readFile(join(directory, "package.json"), "utf8"))
  assert.deepEqual(manifest, {
    ...pkg,
    files: ["dist", "docs/" + release.inventoryRevision],
    docsSdk: {
      schemaVersion: 1,
      distribution: "embedded",
      inventoryRevision: release.inventoryRevision,
    },
  })
  await assert.rejects(embedPackageDocs({ directory }), /clean staging directory/)
  const opened = await discoverDocumentation(directory, pkg.name)
  assert.equal(opened.status, "opened")
  const result = await opened.readExport("setup")
  assert.equal(result.status, "exact")
  assert.equal(result.kind, "markdown")
  assert.equal(result.value.markdown, guide)
  assert.equal(result.value.provenance[0]?.source, "README.md")
  assert.equal((await opened.readExport("unknown")).status, "not-found")
  const { documents } = JSON.parse(
    await readFile(join(release.directory, "manifest.json"), "utf8"),
  ) as import("@docs-sdk-dev/reader").Manifest
  const artifact = documents[0]!.markdown
  await writeFile(join(release.directory, artifact), "tampered")
  await assert.rejects(opened.readExport("setup"), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

test("installed Markdown editions resolve the requested locale and report unavailable translations", async (t) => {
  const directory = await staged(t)
  await writeFile(join(directory, "zh.md"), "# 开始使用")
  await embedPackageDocs({
    directory,
    guides: { setup: { en: "README.md", "zh-CN": "zh.md" }, help: "README.md" },
  })
  const opened = await discoverDocumentation(directory, pkg.name)
  assert.equal(opened.status, "opened")
  assert.equal((await opened.readExport("setup", { locale: "ja" })).status, "unsupported-context")
  for (const [context, expected] of [
    [{}, guide],
    [{ locale: "zh-CN" }, "# 开始使用"],
  ] as const) {
    const result = await opened.readExport("setup", context)
    assert.equal(result.status, "exact")
    assert.equal(result.kind, "markdown")
    assert.equal(result.value.markdown, expected)
  }
})

test("packaging refuses missing defaults, paths outside the stage, and symlinked output", async (t) => {
  const directory = await staged(t)
  const other = await staged(t)
  await symlink(join(other, "README.md"), join(directory, "link.md"))
  await symlink(other, join(directory, "docs"), "dir")
  await assert.rejects(
    embedPackageDocs({ directory, guides: { setup: { fr: "README.md" } } }),
    /default locale/,
  )
  await assert.rejects(
    embedPackageDocs({ directory, guides: { setup: "../README.md" } }),
    /package-relative/,
  )
  await assert.rejects(embedPackageDocs({ directory, guides: { setup: "link.md" } }), /escapes/)
  await assert.rejects(embedPackageDocs({ directory }), /regular docs directory/)
  assert.equal(await readFile(join(directory, "package.json"), "utf8"), JSON.stringify(pkg))
})
