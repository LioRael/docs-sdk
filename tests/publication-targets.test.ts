import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { canonicalJson, openPinnedReader } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest, digestCanonicalArray } from "../packages/node/src/digest.ts"

test("streaming publication fingerprints preserve the canonical digest", () => {
  const parts = [
    "artifact-inventory-v11",
    ["雪", undefined, [], [false, [{ z: "last", a: "first" }]]],
    { renderer: "solid", config: { a: true, b: undefined } },
  ]
  assert.equal(digestCanonicalArray(parts), digest(canonicalJson(parts)))
})

test("a portable publication omits the web bundle, verifies custom delivery and preserves the last successful revision", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, "targets-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/intro.md"), "# Intro\n\nRead me.\n")
  const config = (
    name: string,
  ) => `import { defineConfig, definePublication, publish } from "@docs-sdk-dev/node/config"
export default defineConfig({ publication: definePublication({ targets: [publish.custom({ id: "titles", version: "1",
  requires: ["semantic"], async deliver(manifest) { return { [${JSON.stringify(name)}]: manifest.documents[0].title } } })] }) })`
  await writeFile(resolve(root, "docs.config.ts"), config("index.txt"))
  const build = await buildSite(root)
  const host = {
    sha256: digest,
    readBytes: (path: string) => readFile(resolve(root, build.directory, path)),
  }
  const reader = await openPinnedReader(build.inventoryRevision, host)
  assert.deepEqual(
    reader.projectionCatalog().catalog?.targets.map((entry) => entry.target),
    ["markdown", "semantic"],
  )
  assert.deepEqual(reader.projectionCatalog().catalog?.deliveries, [
    { id: "titles", version: "1", requires: ["semantic"], files: ["delivery/titles/index.txt"] },
  ])
  assert.equal(await reader.readText("delivery/titles/index.txt"), "Intro")
  assert.match(
    (await reader.reader.read(reader.manifest.documents[0]!.identity))!.markdown,
    /Read me/,
  )
  assert.ok(reader.manifest.semantic)
  assert.equal(reader.manifest.search, undefined)
  await assert.rejects(reader.readText("index.html"), { code: "DOCS_ARTIFACT_INTEGRITY" })
  assert.equal((await buildSite(root)).inventoryRevision, build.inventoryRevision)
  await writeFile(resolve(root, "docs.config.ts"), config("../index.txt"))
  await assert.rejects(buildSite(root), { code: "DOCS_PUBLICATION_INVALID" })
  assert.equal(
    (await openPinnedReader(build.inventoryRevision, host)).buildRevision,
    build.buildRevision,
  )
})

test("independent checkouts at different depths publish the same web inventory", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const parent = await mkdtemp(resolve(directory, "portable-web-"))
  t.after(() => rm(parent, { recursive: true, force: true }))
  const revisions = []
  for (const project of [resolve(parent, "one"), resolve(parent, "nested/two")]) {
    await mkdir(resolve(project, "content/pages/guide"), { recursive: true })
    await writeFile(
      resolve(project, "content/pages/guide/intro.md"),
      "# Start here\n\nRead this first.\n",
    )
    const build = await buildSite(project)
    const publication = await openPinnedReader(build.inventoryRevision, {
      sha256: digest,
      readBytes: (path) => readFile(resolve(project, build.directory, path)),
    })
    assert.deepEqual(
      publication.projectionCatalog().catalog?.targets.map(({ target }) => target),
      ["web", "markdown", "semantic", "search"],
    )
    assert.match(await publication.readText("guide/intro/index.html"), /Start here · Documentation/)
    await assert.rejects(publication.readText(".vite/manifest.json"), {
      code: "DOCS_ARTIFACT_INTEGRITY",
    })
    revisions.push(build.inventoryRevision)
  }
  assert.equal(revisions[1], revisions[0])
})

test("the opt-in skill target publishes only selected references and detects changed instructions and docs", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, "published-skill-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, "package.json"),
    JSON.stringify({ name: "use-garden", version: "1.2.3", type: "module" }),
  )
  await writeFile(resolve(root, "content/pages/guide/water.md"), "# Water\n\nWater weekly.")
  await writeFile(resolve(root, "content/pages/guide/soil.md"), "# Soil\n\nUnselected reference.")
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import {publish} from "@docs-sdk-dev/node/config"
export default {publication:{targets:[publish.skills([{name:"gardener",description:"Care for a garden.",instructions:"Read the watering guide.",
references:[{name:"watering",document:{scope:"guide",id:"water"},section:"body"}]}])]}}`,
  )
  async function build() {
    const result = await buildSite(root)
    const release = await realpath(resolve(root, result.directory))
    const pinned = await openPinnedReader(result.inventoryRevision, {
      sha256: digest,
      readBytes: (path) => readFile(resolve(release, path)),
    })
    const prefix = "delivery/skills/gardener/"
    const receipt = JSON.parse(await pinned.readText(prefix + "receipt.json")) as {
      package: unknown
      buildRevision: string
      instructionsSha256: string
      references: { sha256: string }[]
    }
    assert.deepEqual(receipt.package, { name: "use-garden", version: "1.2.3" })
    assert.equal(receipt.buildRevision, result.buildRevision)
    assert.equal(receipt.instructionsSha256, digest(await pinned.readText(prefix + "SKILL.md")))
    assert.equal(
      receipt.references[0].sha256,
      digest(await pinned.readText(prefix + "references/watering.md")),
    )
    await assert.rejects(pinned.readText(prefix + "references/soil.md"), {
      code: "DOCS_ARTIFACT_INTEGRITY",
    })
    return { pinned, receipt, release }
  }
  const original = await build()
  const installed = resolve(root, ".docs-sdk/installed/gardener")
  await cp(resolve(original.release, "delivery/skills/gardener"), installed, { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/water.md"), "# Water\n\nWater when dry.")
  const updated = await build()
  assert.notEqual(updated.receipt.references[0].sha256, original.receipt.references[0].sha256)
  assert.equal(updated.receipt.instructionsSha256, original.receipt.instructionsSha256)
  const { reviewSkillUpdate } = await import("@docs-sdk-dev/reader/skills")
  const host = { read: (file: string) => readFile(resolve(installed, file)), sha256: digest }
  const clean = await reviewSkillUpdate("gardener", original.pinned, updated.pinned, host)
  assert.deepEqual(
    clean.changes.map((row) => [row.file, row.action]),
    [
      ["SKILL.md", "current"],
      ["receipt.json", "update"],
      ["references/watering.md", "update"],
    ],
  )
  await writeFile(resolve(installed, "references/watering.md"), "My local notes")
  const edited = await reviewSkillUpdate("gardener", original.pinned, updated.pinned, host)
  assert.ok(edited.hasLocalChanges)
  assert.equal(
    edited.changes.find((row) => row.file === "references/watering.md")?.action,
    "local-change",
  )
})

test("fixed Git history publishes readable commit editions and an RSS feed from the same records", async (t) => {
  const { execFileSync } = await import("node:child_process")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/git-feed-"))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 3 }))
  const repository = resolve(root, ".docs-sdk/upstream")
  await mkdir(repository, { recursive: true })
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", repository, ...args], { encoding: "utf8" }).trim()
  git("init", "--quiet")
  const commit = (title: string, body: string) => {
    git(
      "-c",
      "user.name=Docs",
      "-c",
      "user.email=docs@example.org",
      "commit",
      "--no-gpg-sign",
      "--allow-empty",
      "-qm",
      title,
      "-m",
      body,
    )
    return git("rev-parse", "HEAD")
  }
  const first = commit("First release", "Initial build")
  const pin = commit("Add A & B", "Changes <here> & there.")
  const config = (
    revision: string,
  ) => `import { defineConfig, gitChangelog, publish } from "@docs-sdk-dev/node/config"
export default defineConfig(async () => {
  const changes = await gitChangelog(${JSON.stringify(repository)}, { commit: ${JSON.stringify(revision)}, baseUrl: "https://docs.example/handbook/" })
  return { collections: [changes.collection], publication: { targets: [changes.feed, publish.webMcp()] } }
})`
  await writeFile(resolve(root, "docs.config.ts"), config(pin))
  const build = await buildSite(root)
  commit("Unpublished note", "The branch has advanced.")
  assert.equal((await buildSite(root)).inventoryRevision, build.inventoryRevision)
  const reader = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (file) => readFile(resolve(root, build.directory, file)),
  })
  assert.deepEqual(
    reader.manifest.documents.map((item) => item.identity.id).sort(),
    [first, pin].sort(),
  )
  const doc = reader.manifest.documents.find((item) => item.identity.id === pin)!
  assert.match((await reader.reader.read(doc.identity))!.markdown, /Changes <here> & there/)
  const feed = await reader.readText("delivery/changelog-rss/feed.xml")
  assert.match(feed, /Add A &amp; B/)
  assert.match(feed, /Changes &lt;here&gt; &amp; there/)
  assert.ok(feed.includes("https://docs.example/handbook/" + doc.markdown))
  assert.ok(feed.indexOf(pin) < feed.indexOf(first))
  assert.doesNotMatch(feed, /Unpublished note/)
  assert.match(await reader.readText("delivery/webmcp/index.html"), /llms-full.txt/)
  assert.equal(
    reader.projectionCatalog().catalog?.targets.some((item) => item.target === "web"),
    false,
  )
  await writeFile(resolve(root, "docs.config.ts"), config("HEAD"))
  await assert.rejects(buildSite(root), /full commit object ID/)
})
