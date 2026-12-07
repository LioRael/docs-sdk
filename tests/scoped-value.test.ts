import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { documentMarkdown } from "@docs-sdk-dev/core"
import { capture, loadProject, project } from "@docs-sdk-dev/node/internal/project"

test("named Values resolve by physical scope, retain provenance, and preserve explicit namespaces", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/named-values-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function put(file: string, text: string) {
    const path = join(root, file)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, text)
  }
  await put("package.json", '{"type":"module","version":"1.2.3"}')
  await put("docs.config.ts", 'export default { values: { data: { version: "explicit" } } }')
  await put(
    "value.ts",
    'export default { version: "global", origin: "root", settings: { target: "root" } }',
  )
  await put("content/value.json", '{"version":"content","package":"@scope/pkg"}')
  await put("content/pages/guide/value.json", '{"version":"folder","settings":{"target":"folder"}}')
  await put(
    "content/pages/guide/setup.value.json",
    '{"version":"document","settings":{"target":null}}',
  )
  await put(
    "content/pages/guide/setup.mdx",
    '# Setup\n\nRelease {{version}}. <Value ref="settings#target" />.\n',
  )
  await put(
    "content/pages/guide/intro.md",
    "# Intro\n\n{{version}} {{package}} {{origin}} {{settings#target}} {{data.version}}\n",
  )
  async function compile() {
    const snapshot = await capture(root)
    return project(snapshot, await loadProject(root, snapshot)).compile()
  }
  const documents = await compile()
  const setup = documents.find(({ identity }) => identity.id === "setup")!
  const intro = documents.find(({ identity }) => identity.id === "intro")!
  assert.equal(documents.length, 2)
  assert.match(documentMarkdown(setup), /Release document\. null\./)
  assert.match(documentMarkdown(intro), /folder @scope\/pkg root folder explicit/)
  assert.ok(
    setup.sections.some(({ artifacts }) =>
      artifacts.some(({ provenance }) =>
        provenance.some(
          ({ source, revision }) => source === "content/pages/guide/setup.value.json" && !!revision,
        ),
      ),
    ),
  )
  await put(
    "content/pages/guide/setup.value.json",
    '{"version":"updated","settings":{"target":null}}',
  )
  assert.match(
    documentMarkdown((await compile()).find(({ identity }) => identity.id === "setup")!),
    /Release updated/,
  )
  await put("content/pages/guide/value.ts", "export default {}")
  await assert.rejects(compile, { code: "DOCS_RESOURCE_CONFLICT" })
})
