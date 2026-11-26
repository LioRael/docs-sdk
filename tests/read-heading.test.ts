import test from "node:test"
import assert from "node:assert/strict"
import { createCompiler, createManifest, documentMarkdown, sectionMarkdown } from "@docs-sdk-dev/core"
import { createReader } from "@docs-sdk-dev/core/reader"

const text = ["Intro.", "", "## Install", "", "Run it.", "", "```md", "## Not a heading", "```", "", "### With bun", "", "bun add x",
  "", "## Configure", "", "Set colors.", ""].join("\n")
const guide = await createCompiler(async () => ({ text, revision: "r" })).page({ id: "setup", scope: "guide", title: "Setup", file: "content/setup.md" })
const manifest = createManifest([guide], "b")
const files = new Map<string, string>([[manifest.documents[0]!.markdown, documentMarkdown(guide)],
  ...guide.sections.map((section, index) => [manifest.documents[0]!.sections[index]!.markdown, sectionMarkdown(section)] as [string, string])])
const reader = createReader(manifest, async path => files.get(path)!)
const identity = { scope: "guide", id: "setup" }

test("the manifest lists a section's headings in order", () => {
  assert.deepEqual(manifest.documents[0]!.sections[0]!.headings, [{ id: "install", text: "Install", depth: 2 },
    { id: "with-bun", text: "With bun", depth: 3 }, { id: "configure", text: "Configure", depth: 2 }])
})

test("a heading read returns its part of the section, including deeper headings and ignoring fenced code", async () => {
  const install = await reader.read(identity, "body", "install")
  assert.deepEqual(install && "heading" in install ? install.heading : undefined, { id: "install", text: "Install", depth: 2 })
  assert.equal(install?.markdown, "## Install\n\nRun it.\n\n```md\n## Not a heading\n```\n\n### With bun\n\nbun add x\n")
  assert.equal((await reader.read(identity, "body", "with-bun"))?.markdown, "### With bun\n\nbun add x\n")
  assert.equal((await reader.read(identity, "body", "configure"))?.markdown, "## Configure\n\nSet colors.\n")
})

test("a missing heading or section is null, never another part", async () => {
  assert.equal(await reader.read(identity, "body", "missing"), null)
  assert.equal(await reader.read(identity, "nope", "install"), null)
  assert.match((await reader.read(identity, "body"))!.markdown, /Intro\.[\s\S]*Set colors\./)
})
