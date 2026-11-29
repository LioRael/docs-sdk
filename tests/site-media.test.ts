import assert from "node:assert/strict"
import test from "node:test"
import { inspectMdx, markdownLinks } from "@docs-sdk-dev/core"
import { compileMarkdown } from "../packages/core/src/markdown.ts"
import { isMediaBlock, parseContentMdx, projectContent } from "@docs-sdk-dev/core/content"
import { cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { buildSite } from "../packages/cli/src/operations.ts"
import { applyFumadocs, migrateFumadocs } from "../packages/cli/src/migrate.ts"
import { impact } from "../packages/cli/src/impact.ts"

const audio = '<Audio src="/media/field.wav?day=1&amp;take=2" title="Field sounds" transcript="/media/field.txt" transcriptTitle="Read the transcript" />'
const video = '<Video src="https://media.example.com/tour.webm" title="Field tour" />'

test("MDX media projects a player and a readable link through both authoring paths", () => {
  const source = audio + "\n\n" + video
  const compiled = compileMarkdown(source, "recordings.mdx")
  assert.match(compiled.html, /<audio controls preload="none" aria-label="Field sounds" src="\/media\/field\.wav\?day=1&#x26;take=2"><\/audio>/)
  assert.match(compiled.html, /<video controls.*https:\/\/media\.example\.com\/tour\.webm/)
  assert.match(compiled.markdown, /\[Read the transcript\]\(\/media\/field\.txt\)/)
  assert.match(compiled.markdown, /\[Field tour\]\(https:\/\/media\.example\.com\/tour\.webm\)/)
  assert.deepEqual(compiled.losses.map(loss => [loss.kind, loss.line]), [["media-player", 1], ["media-player", 3]])
  assert.deepEqual(compiled.links, [
    { url: "/media/field.wav?day=1&take=2", line: 1, media: true },
    { url: "/media/field.txt", line: 1 },
  ])
  const links = markdownLinks(source, { mdx: true, sourceRanges: true })
  assert.equal(source.slice(links[0]!.pathRange!.start, links[0]!.pathRange!.end), "/media/field.wav")
  const rewritten = compileMarkdown(source, "recordings.mdx", undefined, 1, (_file, url) => url.startsWith("/") ? "/product" + url : url)
  assert.match(rewritten.html, /src="\/product\/media\/field\.wav/)
  assert.match(rewritten.html, /href="\/product\/media\/field\.txt/)
  assert.match(rewritten.markdown, /\[Field sounds\]\(\/product\/media\/field\.wav/)
  const native = parseContentMdx(source).content
  assert.deepEqual(native.blocks.map(block => block.type), ["media", "media"])
  assert.equal(projectContent(native).html, compiled.html)
  assert.match(compileMarkdown("> " + audio, "recordings.mdx").html, /<audio /)
  const nested = parseContentMdx("> " + audio)
  assert.equal(nested.losses[0]?.target, "web")
  assert.equal(nested.losses[0]?.kind, "media-player")
  assert.match(projectContent(nested.content).markdown, /\[Field sounds\]/)
  const remote = { type: "media", kind: "audio", title: "Media" }
  for (const url of ["//example.com/media", "/\\example.com/media", "/clip/..//example.com/media", "/%2fexternal", "javascript:alert(1)"]) {
    assert.equal(isMediaBlock({ ...remote, url }), false)
  }
  for (const unsafe of [audio.replace("/media/field.wav", "//media.example.com/field.wav"), video.replace(" />", ' transcript="/notes" />'),
    video.replace('title="Field tour"', 'title={title}'), "<Audio src=\"/media/field.wav\" title=\"Field sounds\">Plain text</Audio>"]) {
    assert.equal(inspectMdx(unsafe)[0]?.supported, false)
    assert.throws(() => compileMarkdown(unsafe, "recordings.mdx"), { code: "DOCS_PROJECTION_MISSING" })
  }
})

test("the Site checks local player sources before publishing", async t => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "media-site-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(resolve(root, "content/pages/guide/recording.mdx"), "# Recording\n\n" + audio + "\n")
  await assert.rejects(buildSite(root), { code: "DOCS_LINK_BROKEN",
    location: { source: "content/pages/guide/recording.mdx", line: 3, document: '["guide","recording",[]]' } })
  await mkdir(resolve(root, "public/media"), { recursive: true })
  await cp("tests/fixtures/field-tone.wav", resolve(root, "public/media/field.wav"))
  await writeFile(resolve(root, "public/media/field.txt"), "Wind in the trees.")
  const build = await buildSite(root)
  assert.equal(build.documents, 1)
  await writeFile(resolve(root, "public/media/field.wav"), "Changed recording bytes.")
  const report = await impact(root)
  assert.ok("assetDependants" in report)
  assert.deepEqual(report.assetDependants, [
    { path: "public/media/field.wav", change: "modified", documents: [{ route: "/guide/recording/", sections: ["body"] }] },
  ])
})

test("Fumadocs migration pins the bytes of a referenced public recording", async t => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "media-migration-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "legacy"))
  await mkdir(resolve(root, "public/media"), { recursive: true })
  const recording = resolve(root, "public/media/field.wav")
  const body = '---\ntitle: Field recording\n---\n\n' + audio + "\n"
  await writeFile(resolve(root, "legacy/index.mdx"), body)
  await cp("tests/fixtures/field-tone.wav", recording)
  await writeFile(resolve(root, "public/media/field.txt"), "Wind in the trees.")
  const options = { source: "legacy" }
  const plan = await migrateFumadocs(root, options)
  assert.deepEqual(plan.diagnostics, [])
  await writeFile(recording, "Changed recording bytes.")
  await assert.rejects(applyFumadocs(root, { ...options, expectedPlan: plan.planRevision }), { code: "DOCS_PLAN_STALE" })
})
