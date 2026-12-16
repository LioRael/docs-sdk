import { playground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import {
  createMemoryContentStore,
  createEditSession,
  diffContent,
  inspectMarkdownBlocks,
  patchContent,
} from "@docs-sdk-dev/core/edit"
import { parseContentMarkdown } from "@docs-sdk-dev/core/content"

type MdxListing = {
  total: number
  nextOffset?: number
  ownership: string
  revision: string
  elements: { offset: number; attributes: { start: number; end: number }[] }[]
  diagnostics: { code: string }[]
}

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const store = () => createMemoryContentStore(digest)
test("Markdown drafts preserve surrounding source, compare revisions and publish selected documents atomically", async () => {
  const db = store()
  const first = await db.commit("intro", null, {
    format: "markdown",
    source: "# Intro\r\n\r\nUse **v1**.\r\n",
  })
  await db.commit("private", null, { format: "markdown", source: "draft only" })
  const publicOne = db.publish(null, { intro: first.revision })
  const editor = createEditSession(first, db)
  const stale = createEditSession(first, db)
  editor.apply([{ type: "source.replace", start: 17, end: 19, expected: "v1", text: "v2" }])
  assert.deepEqual(editor.review(), {
    baseRevision: first.revision,
    diff: {
      kind: "patch",
      patch: { type: "source.replace", start: 18, end: 19, expected: "1", text: "2" },
    },
  })
  const second = await editor.commit()
  assert.deepEqual(editor.review(), { baseRevision: second.revision, diff: { kind: "unchanged" } })
  assert.deepEqual(second.value, { format: "markdown", source: "# Intro\r\n\r\nUse **v2**.\r\n" })
  stale.apply([{ type: "source.replace", start: 18, end: 19, expected: "1", text: "3" }])
  const staleReview = stale.review()
  await assert.rejects(stale.commit(), { code: "DOCS_REVISION_CONFLICT" })
  assert.deepEqual(stale.review(), staleReview)
  assert.deepEqual(db.readPublished("intro"), first)
  assert.equal(db.readPublished("private"), null)
  assert.throws(() => db.publish(publicOne.revision, { intro: first.revision }), {
    code: "DOCS_REVISION_CONFLICT",
  })
  const publicTwo = db.publish(publicOne.revision, { intro: second.revision })
  assert.deepEqual(db.readPublished("intro", publicOne.revision), first)
  assert.deepEqual(db.rollback(publicTwo.revision, publicOne.revision), publicOne)
  assert.deepEqual(await db.read("intro"), second)
  assert.deepEqual(db.readPublished("intro"), first)
})

test("structured patches apply in one batch, preserve inputs and retain the working copy on failure", async () => {
  const db = store()
  const original = {
    format: "blocks" as const,
    content: parseContentMarkdown("Alpha\n\nBeta").content,
  }
  const revision = await db.commit("page", null, original)
  const session = createEditSession(revision, db)
  const move = { type: "blocks.move" as const, index: 0, count: 1, destination: 1 }
  const invalid = { type: "blocks.splice" as const, index: 99, remove: 0, insert: [] }
  assert.throws(() => session.apply([move, invalid]), { code: "DOCS_EDIT_INVALID" })
  assert.deepEqual(session.preview(), original)
  session.apply([move])
  assert.deepEqual(session.preview(), patchContent(original, move))
  assert.deepEqual(await db.read("page"), revision)
  assert.notEqual((await session.commit()).revision, revision.revision)
  assert.deepEqual(await db.read("page", revision.revision), revision)
})

test("authored content diffs replay exactly and preserve Unicode boundaries and common blocks", () => {
  const markdown = (source: string) => ({ format: "markdown" as const, source })
  for (const symbol of ["🙃", "\u{1fa42}"]) {
    const before = markdown("Title\r\n\r\nKeep 🙂 after.\r\n")
    const after = markdown(`Title\r\n\r\nKeep ${symbol} after.\r\n`)
    const result = diffContent(before, after)
    assert.ok(result.kind === "patch" && result.patch.type === "source.replace")
    assert.equal(result.patch.expected, "🙂")
    assert.equal(result.patch.text, symbol)
    assert.deepEqual(patchContent(before, result.patch), after)
  }

  const blocks = (source: string) => ({
    format: "blocks" as const,
    content: parseContentMarkdown(source).content,
  })
  const before = blocks("Alpha\n\nBeta\n\nGamma")
  const after = blocks("Alpha\n\nChanged\n\nGamma")
  const result = diffContent(before, after)
  assert.ok(result.kind === "patch" && result.patch.type === "blocks.splice")
  assert.deepEqual([result.patch.index, result.patch.remove], [1, 1])
  assert.deepEqual(patchContent(before, result.patch), after)
  assert.deepEqual(diffContent(before, structuredClone(before)), { kind: "unchanged" })
  assert.deepEqual(diffContent(before, markdown("new source")), {
    kind: "replacement",
    before,
    after: markdown("new source"),
  })
})

test("an editor previews a shared FAQ and rolls back publication while retaining its newer draft", async () => {
  const { editorialPreview } = await import("../examples/content/src/editorial-preview.ts")
  const result = await editorialPreview(
    "tests/fixtures/fumadocs/content/docs/faq.md",
    "MIT",
    "reviewed MIT",
  )
  assert.match(result.preview, /reviewed MIT/)
  assert.deepEqual(result.draft, result.published)
  assert.notEqual(result.published?.revision, result.restored?.revision)
})

test("an agent edits a literal MDX property transactionally without reformatting unrelated source", async () => {
  const { editableMdxElements } = await import("@docs-sdk-dev/core/edit")
  const { compileMarkdown } = await import("../packages/core/src/markdown.ts")
  const db = store()
  const source =
    "---\r\ndescription: '{draft}'\r\n---\r\n\r\n# 💡\r\n\r\n<Callout type = 'info' title=\"Old\">\r\nKeep **all** prose.\r\n</Callout>\r\n"
  const initial = await db.commit("guide.mdx", null, { format: "markdown", source })
  const session = createEditSession(initial, db)
  const [element] = editableMdxElements(source)
  assert.equal(element?.offset, source.indexOf("<Callout"))
  const edit = {
    type: "mdx.attribute" as const,
    offset: element!.offset,
    component: "Callout",
    name: "type",
    expected: "info",
    value: "warn",
  }
  const rename = { ...edit, name: "title", expected: "Old", value: 'Read "A&B"' }
  session.apply([edit, rename])
  const draft = session.preview()
  assert.ok(draft.format === "markdown")
  assert.equal(
    draft.source,
    source.replace("'info'", "'warn'").replace('"Old"', '"Read &quot;A&amp;B&quot;"'),
  )
  assert.match(
    compileMarkdown(draft.source.slice(draft.source.indexOf("<Callout")), "guide.mdx").html,
    /Read "A(?:&#x26;|&amp;)B"/,
  )
  assert.throws(() => session.apply([edit]), { code: "DOCS_EDIT_INVALID" })
  assert.throws(() => session.apply([{ ...edit, expected: "warn", value: "unknown-kind" }]), {
    code: "DOCS_EDIT_INVALID",
  })
  assert.deepEqual(session.preview(), draft)
  session.apply([
    { ...rename, expected: rename.value, value: null },
    { ...rename, expected: null, value: "Review" },
  ])
  const saved = await session.commit()
  assert.ok(
    saved.value.format === "markdown" && saved.value.source.includes('<Callout title="Review"'),
  )
  assert.deepEqual(await db.read("guide.mdx", initial.revision), initial)
  assert.throws(() => editableMdxElements("<Callout title={runtime()}>Hi</Callout>"), {
    code: "DOCS_EDIT_INVALID",
  })
})

test("the read-only MDX operation previews both targets at a pinned revision without loading project code", async () => {
  const { previewMdx } = await import("../packages/cli/src/mdx-preview.ts")
  const { readFile } = await import("node:fs/promises")
  const file = "content/pages/guide/authoring.mdx"
  const original = await readFile(playground + "/" + file, "utf8")
  const first = await previewMdx(playground, { file })
  const element = first.elements.find((item) => item.component === "Callout")!
  const edit = {
    type: "mdx.attribute" as const,
    component: element.component,
    offset: element.offset,
    name: "title",
    expected: null,
    value: "Review edition",
  }
  const preview = await previewMdx(playground, { file, edit, expectedRevision: first.revision })
  assert.match(preview.preview.html, /Review edition/)
  assert.match(preview.preview.markdown, /Review edition/)
  assert.notEqual(preview.candidateRevision, first.revision)
  assert.equal(await readFile(playground + "/" + file, "utf8"), original)
  await assert.rejects(previewMdx(playground, { file, edit, expectedRevision: "old" }), {
    code: "DOCS_PLAN_STALE",
  })
})

test("audience views pin the reviewed release and scope exports, reads and cache revisions", async () => {
  const { createPublishedView } = await import("@docs-sdk-dev/core/edit")
  const store = createMemoryContentStore(digest)
  const guide = await store.commit("guide", null, { format: "markdown", source: "Published" })
  const notes = await store.commit("notes", null, { format: "markdown", source: "Staff only" })
  const first = store.publish(null, { guide: guide.revision, notes: notes.revision })
  const allowed = ["guide", "absent"]
  const reads: string[] = []
  const viewer = createPublishedView(
    {
      readPublished(id, release) {
        reads.push(id)
        return store.readPublished(id, release)
      },
    },
    first,
    allowed,
  )
  allowed.push("notes")
  assert.equal(await viewer.read("notes"), null)
  assert.deepEqual(reads, [])
  assert.deepEqual(viewer.list(), ["guide"])
  const draft = await store.commit("notes", notes.revision, {
    format: "markdown",
    source: "Updated staff note",
  })
  const second = store.publish(first.revision, { guide: guide.revision, notes: draft.revision })
  assert.equal(
    createPublishedView(store, second, ["guide"]).revision(digest),
    viewer.revision(digest),
  )
  assert.notEqual(
    createPublishedView(store, second, ["notes"]).revision(digest),
    viewer.revision(digest),
  )
  const revised = await store.commit("guide", guide.revision, {
    format: "markdown",
    source: "Next",
  })
  store.publish(second.revision, { guide: revised.revision })
  Object.assign(first.documents, { guide: "changed by host" })
  assert.deepEqual(await viewer.exportDocuments(), [guide])
  const corrupt = createPublishedView(
    { readPublished: () => revised },
    { revision: first.revision, documents: { guide: guide.revision } },
    ["guide"],
  )
  await assert.rejects(corrupt.exportDocuments(), { code: "DOCS_STORE_INTEGRITY" })
  const pinned = { revision: first.revision, documents: { guide: guide.revision } }
  for (const batch of [[], [notes], [revised], [guide, notes]]) {
    const invalid = createPublishedView(
      { readPublished: store.readPublished, readPublishedBatch: () => batch },
      pinned,
      ["guide"],
    )
    await assert.rejects(invalid.exportDocuments(), { code: "DOCS_STORE_INTEGRITY" })
  }
})

test("reviewed Markdown block replacement preserves other source and rejects parser boundary changes", async () => {
  const db = store()
  const source = "# Guide 🔑\r\n\r\nUse **the key**.\r\n\r\nKeep  the surrounding text.\r\n"
  const expected = "Use **the key**."
  const editor = createEditSession(
    await db.commit("guide", null, { format: "markdown", source }),
    db,
  )
  const edit = {
    type: "markdown.block" as const,
    start: source.indexOf(expected),
    expected,
    replacement: "Read the *token*.",
  }
  for (const replacement of ["First.\n\nSecond.", "\x60\x60\x60ts", ""]) {
    assert.throws(() => editor.apply([{ ...edit, replacement }]), { code: "DOCS_EDIT_INVALID" })
    assert.deepEqual(editor.preview(), { format: "markdown", source })
  }
  editor.apply([edit])
  assert.throws(() => editor.apply([edit]), { code: "DOCS_EDIT_INVALID" })
  assert.deepEqual((await editor.commit()).value, {
    format: "markdown",
    source: source.replace(expected, edit.replacement),
  })
})

test("review a nested Markdown procedure, commit only the selected bytes and publish the pinned draft", async () => {
  const db = store()
  const source =
    "# Gate 🔑\r\n\r\n2. Inspect\r\n\r\n   > Before.\r\n   >\r\n   > ````sh\r\n   > gate status\r\n   > ````\r\n   >\r\n   > After.\r\n\r\n3. Keep  spacing.\r\n"
  const listing = inspectMarkdownBlocks(source)
  const selected = listing.find((block) => block.type === "code")!
  const expected = source.slice(selected.start, selected.end)
  assert.deepEqual(selected.path, [1, 0, 1, 1])
  assert.equal(expected, "````sh\r\n   > gate status\r\n   > ````")
  const base = await db.commit("procedure", null, { format: "markdown", source })
  const session = createEditSession(base, db)
  const patch = {
    type: "markdown.block" as const,
    path: selected.path,
    start: selected.start,
    expected,
    replacement: expected.replace("gate status", "gate open"),
  }
  for (const invalid of [
    { ...patch, path: [1, 1] },
    { ...patch, start: selected.start - 1 },
    { ...patch, replacement: "First.\r\n   >\r\n   > Second." },
    { ...patch, replacement: "````sh" },
    { ...patch, replacement: "Command.\r\n\r\nOutside." },
  ]) {
    assert.throws(() => session.apply([invalid]), { code: "DOCS_EDIT_INVALID" })
    assert.deepEqual(session.preview(), base.value)
  }
  session.apply([patch])
  assert.throws(() => session.apply([patch]), { code: "DOCS_EDIT_INVALID" })
  const saved = await session.commit()
  const release = db.publish(null, { procedure: saved.revision })
  assert.deepEqual(db.readPublished("procedure", release.revision)?.value, {
    format: "markdown",
    source: source.replace("gate status", "gate open"),
  })
})

test("local MDX edits apply reviewed bytes once and reject a stale or different candidate", async (t) => {
  const { mkdir, mkdtemp, readFile, rm, writeFile } = await import("node:fs/promises")
  const { join } = await import("node:path")
  const { tmpdir } = await import("node:os")
  const { createMcpServer } = await import("../packages/cli/src/mcp.ts")
  const { previewMdx } = await import("../packages/cli/src/mdx-preview.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-mdx-apply-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    'throw new Error("Project code must stay unloaded")',
  )
  const file = "content/pages/guide/intro.mdx",
    path = join(root, file)
  const original =
    "  --- \r\ndescription: 'Read {this} 📚'\r\n ---\r\n\r\n# Intro\r\n\r\n<Callout type='info'>\r\n\r\nStay safe.\r\n\r\n</Callout>\r\n"
  await writeFile(path, original)
  const { revision, elements } = await previewMdx(root, { file })
  const edit = {
    type: "mdx.attribute" as const,
    offset: elements[0]!.offset,
    component: "Callout",
    name: "type",
    expected: "info",
    value: "warn",
  }
  const input = { file, edit, expectedRevision: revision }
  const review = await previewMdx(root, input)
  const request = {
    ...input,
    candidateRevision: review.candidateRevision,
    expectedSnapshot: review.snapshot,
    review: review.review,
  }
  assert.equal(review.sourceRevision, revision)
  const call = async (allow: ("read" | "write")[], args = request) => {
    const server = createMcpServer({ advanced: true, root, allow, allowProjectCode: false })
    await server.handle({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    })
    const response = (await server.handle({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "content_mdx_apply", arguments: args },
    })) as { result: { isError: boolean; content: { text: string }[] } }
    return JSON.parse(response.result.content[0]!.text) as {
      status?: string
      diagnostics: { code: string }[]
    }
  }
  assert.equal((await call(["read"])).status, "denied")
  assert.equal(
    (await call(["write"], { ...request, candidateRevision: revision })).diagnostics[0].code,
    "DOCS_WRITE_CONFLICT",
  )
  const config = join(root, "docs.config.ts")
  const capturedConfig = await readFile(config, "utf8")
  await writeFile(config, capturedConfig + "\n// Concurrent change outside the page.")
  assert.equal((await call(["write"])).diagnostics[0].code, "DOCS_PLAN_STALE")
  await writeFile(config, capturedConfig)
  assert.equal(
    (await call(["write"], { ...request, review: "a".repeat(64) })).diagnostics[0].code,
    "DOCS_WRITE_CONFLICT",
  )
  assert.equal(await readFile(path, "utf8"), original)
  await writeFile(path, original + "\r\nConcurrent change.")
  assert.equal((await call(["write"])).diagnostics[0].code, "DOCS_PLAN_STALE")
  await writeFile(path, original)
  assert.deepEqual(await call(["write"]), { status: "applied", sourceApplied: true })
  assert.deepEqual(await call(["write"]), { status: "already_current", sourceApplied: false })
  assert.equal(await readFile(path, "utf8"), original.replace("type='info'", "type='warn'"))
})

test("CLI and read-only MCP page through MDX elements pinned to the inspected source", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { join } = await import("node:path")
  const { tmpdir } = await import("node:os")
  const { fileURLToPath } = await import("node:url")
  const { createMcpServer } = await import("../packages/cli/src/mcp.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-mdx-inspect-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    'throw new Error("Project code must stay unloaded")',
  )
  const file = "content/pages/guide/intro.mdx"
  const first = "<Callout type='info'>\r\n\r\nFirst\r\n\r\n</Callout>"
  const second = '<Callout title="Second">\r\n\r\nSecond\r\n\r\n</Callout>'
  const original =
    "  --- \r\ndescription: 'Read {this} 📚'\r\n ---\r\n\r\n# Intro\r\n\r\n" +
    first +
    "\r\n\r\n" +
    second
  await writeFile(join(root, file), original)
  const cli = fileURLToPath(new URL("../packages/cli/dist/cli.js", import.meta.url))
  const listing = JSON.parse(
    execFileSync(
      process.execPath,
      [cli, "mdx-inspect", JSON.stringify({ file, limit: 1 }), "--root", root],
      { encoding: "utf8" },
    ),
  ) as MdxListing
  assert.equal(listing.total, 2)
  assert.equal(listing.nextOffset, 1)
  assert.equal(listing.ownership, "local")
  assert.equal(listing.revision, digest(original))
  assert.equal(listing.elements[0].offset, original.indexOf(first))
  assert.equal(listing.elements.length, 1)
  assert.ok(!("preview" in listing))

  const server = createMcpServer({ advanced: true, root, allow: ["read"], allowProjectCode: false })
  await server.handle({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18" },
  })
  const call = async (expectedRevision?: string) => {
    const result = (await server.handle({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "content_mdx_inspect",
        arguments: {
          file,
          offset: listing.nextOffset,
          limit: 1,
          ...(expectedRevision !== undefined && { expectedRevision }),
        },
      },
    })) as { result: { isError: boolean; content: { text: string }[] } }
    return JSON.parse(result.result.content[0]!.text) as MdxListing
  }
  assert.equal((await call()).diagnostics[0].code, "DOCS_PLAN_STALE")
  const last = await call(listing.revision)
  assert.equal(last.nextOffset, undefined)
  assert.equal(last.elements.length, 1)
  assert.equal(last.elements[0].offset, original.indexOf(second))
  const [title] = last.elements[0].attributes
  assert.equal(original.slice(title.start, title.end), 'title="Second"')
  await writeFile(join(root, file), original + "\r\n\r\nConcurrent change.")
  assert.equal((await call(listing.revision)).diagnostics[0].code, "DOCS_PLAN_STALE")
})
