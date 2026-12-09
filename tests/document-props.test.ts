import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import test, { type TestContext } from "node:test"
import { createCompiler, DocsError, pageOutline } from "@docs-sdk-dev/core"
import { semanticOutline } from "@docs-sdk-dev/reader"
import { explainProject } from "../packages/cli/src/workflow.ts"
import { generateProjectDeclarations } from "../packages/node/src/project-symbols.ts"
import { capture, loadProject, project } from "../packages/node/src/project.ts"

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "docs-instance-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  return {
    root,
    async write(path: string, text: string) {
      const file = join(root, "content", "pages", "guide", path)
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, text)
    },
    async compile() {
      const snapshot = await capture(root)
      return project(snapshot, await loadProject(root, snapshot)).compile()
    },
  }
}

const installation = `---
props:
  package:
    type: string
  version:
    type: string
    default: latest
  options:
    type: object
    default: { command: install }
  flags:
    type: array
    required: false
---
# Install

Run {{props.options.command}} {{props.package}}@{{props.version}}.`

test("shared MDX forwards typed props without creating a route or caching another call's arguments", async (t) => {
  const { write, compile } = await fixture(t)
  await write("_shared/install.mdx", installation)
  await write(
    "_shared/wrapper.mdx",
    `---
props:
  target: { type: string }
---
# Wrapper

<Include src="./install.mdx" with={{ package: ref("props.target") }} />`,
  )
  await write(
    "solid.mdx",
    `# Solid

<Include src="./_shared/wrapper.mdx" with={{ target: "@docs-sdk-dev/solid" }} />

<Include src="./_shared/install.mdx" with={{ package: "demo", version: "1.2", options: { command: "add" } }} />`,
  )
  await write(
    "react.mdx",
    `# React

<Include src="./_shared/install.mdx" with={{ package: "@docs-sdk-dev/react" }} />`,
  )
  const documents = await compile()
  assert.deepEqual(documents.map((page) => page.identity.id).sort(), ["react", "solid"])
  const solid = documents.find((page) => page.identity.id === "solid")!.sections[0]!.artifacts[0]!
  const react = documents.find((page) => page.identity.id === "react")!.sections[0]!.artifacts[0]!
  assert.match(solid.markdown, /install @docs-sdk-dev\/solid\\?@latest/)
  assert.match(solid.html, /add demo@1.2/)
  assert.match(react.markdown, /install @docs-sdk-dev\/react\\?@latest/)
  assert.ok(solid.provenance.some(({ source }) => source.endsWith("/_shared/install.mdx")))
})

test("Include reports invalid props at the caller and rejects source cycles", async (t) => {
  const { write, compile } = await fixture(t)
  await write("_shared/install.mdx", installation)
  await write(
    "index.mdx",
    '# Guide\n\n<Include src="./_shared/install.mdx" with={{ package: false }} />',
  )
  await assert.rejects(
    compile(),
    (error) =>
      error instanceof DocsError &&
      error.code === "DOCS_CONTENT_ARGUMENT" &&
      error.location.source?.endsWith("/index.mdx") &&
      error.location.line === 3,
  )
  await write("index.mdx", '# Guide\n\n<Include src="./_shared/install.mdx" />')
  await assert.rejects(compile(), /Missing required prop package/)
  await write("_shared/install.mdx", '# Install\n\n<Include src="./install.mdx" />')
  await assert.rejects(compile(), /Document include cycle/)
  await write("index.mdx", installation)
  await assert.rejects(compile(), /Missing required prop package/)
})

test("published default conditions and opted-in code use initial document values", async (t) => {
  const { write, compile, root } = await fixture(t)
  await write(
    "defaults.mdx",
    [
      "---",
      "props: { package: { type: string, default: relay } }",
      "state: { enabled: false, radius: 8 }",
      "---",
      "# Defaults",
      "",
      "Using {{props.package}}.",
      "",
      '<When test={ref("state.enabled")}>',
      "",
      "## Advanced",
      "",
      "Only after activation.",
      "",
      "</When>",
      "",
      "## Examples",
      "",
      "```text docs-values",
      "radius={{state.radius}}",
      "```",
      "",
    ].join("\n"),
  )
  const artifact = (await compile())[0]!.sections[0]!.artifacts[0]!
  assert.match(artifact.markdown, /Using relay/)
  assert.match(artifact.markdown, /radius=8/)
  assert.doesNotMatch(artifact.markdown, /Only after activation/)
  assert.deepEqual(
    artifact.headings?.map(({ id }) => id),
    ["examples"],
  )
  assert.match(artifact.html, /data-docs-when=.*hidden/)
  assert.match(artifact.html, /data-docs-live-text=/)
  const declarations = await generateProjectDeclarations(root)
  assert.match(declarations, /"guide\/defaults": \{ "package"\?: string \}/)
  assert.match(declarations, /"guide\/defaults": \{ "enabled": boolean; "radius": number \}/)
  const explanation = await explainProject(root, { target: "guide/defaults" })
  assert.equal(explanation.status, "exact")
  assert.ok("documentValues" in explanation)
  assert.deepEqual(explanation.documentValues?.state, ["enabled", "radius"])
  assert.ok(explanation.documentValues?.reads.includes("props.package"))
})

test("the Web outline places hidden State headings in body order with their levels", async (t) => {
  const { write, compile } = await fixture(t)
  await write(
    "outline.mdx",
    [
      "---",
      "state: { middle: false, nested: false }",
      "---",
      "# Outline",
      "",
      "## Before",
      "",
      '<When test={ref("state.middle")}>',
      "",
      "## Middle",
      "",
      '<When test={ref("state.nested")}>',
      "",
      "### Nested",
      "",
      "</When>",
      "",
      "</When>",
      "",
      "## After",
      "",
      "### Details",
      "",
    ].join("\n"),
  )
  const document = (await compile())[0]!
  const anchors = (entries: readonly { anchor: string; hidden?: true }[]) =>
    entries.map(({ anchor, hidden }) => (hidden ? "(" + anchor + ")" : anchor))
  // Reader and Agent projections keep the published default branch.
  assert.deepEqual(anchors(semanticOutline(document)), ["before", "after", "details"])
  assert.deepEqual(pageOutline(document), [
    { anchor: "before", text: "Before", level: 1 },
    { anchor: "middle", text: "Middle", level: 1, hidden: true },
    { anchor: "after", text: "After", level: 1 },
  ])
  const full = pageOutline(document, { mode: "full" })
  assert.deepEqual(anchors(full), ["before", "(middle)", "(nested)", "after", "details"])
  assert.deepEqual(
    full.map((entry) => ["parent" in entry ? entry.parent : undefined, entry.level]),
    [
      [undefined, 2],
      [undefined, 2],
      ["middle", 3],
      [undefined, 2],
      ["after", 3],
    ],
  )
  assert.deepEqual(anchors(pageOutline(document, { depth: [3, 3] })), ["(nested)", "details"])
})

test("derived State projects dependency chains and rejects cycles", async (t) => {
  const { write, compile, root } = await fixture(t)
  const document = (derived: string) =>
    `---
state: { model: { radius: 8 } }
derivedState: ${derived}
---
# Guide

Radius: {{state.display}}.`
  await write("index.mdx", document("{ size: state.model.radius, display: state.size }"))
  const artifact = (await compile())[0]!.sections[0]!.artifacts[0]!
  assert.match(artifact.markdown, /Radius: 8/)
  assert.match(artifact.html, /data-docs-derived-state=/)
  assert.match(await generateProjectDeclarations(root), /readonly "display": number/)
  await write("index.mdx", document("{ size: state.display, display: state.size }"))
  await assert.rejects(compile(), /cycle/i)
  await write("index.mdx", document("{ display: state.missing }"))
  await assert.rejects(compile(), /missing/i)
})

test("a hidden shared source cannot supply restricted content", async (t) => {
  const { write, compile } = await fixture(t)
  await write("_shared/private.mdx", "---\naccess: internal\n---\n# Private\n\nInternal notes.")
  await write("index.mdx", '# Guide\n\n<Include src="./_shared/private.mdx" />')
  await assert.rejects(compile(), /Shared source must be a public Markdown document/)
})

test("TypeScript documents validate an input through Standard Schema before projection", async () => {
  const compiler = createCompiler(
    async () => ({ text: "Install {{props.package}}@{{version}}.", revision: "fixture" }),
    undefined,
    undefined,
    { values: { data: { version: "latest" } } },
  )
  const page = {
    id: "installation",
    scope: "guide",
    title: "Installation",
    file: "guide/installation.mdx",
    props: {
      "~standard": {
        version: 1 as const,
        vendor: "test",
        validate: async (input: unknown) =>
          typeof input === "object" &&
          input !== null &&
          "package" in input &&
          typeof input.package === "string" &&
          input.package.startsWith("@")
            ? { value: { package: input.package } }
            : { issues: [{ message: "Expected a scoped package." }] },
      },
    },
  }
  const document = await compiler.page(page, undefined, { package: "@docs-sdk-dev/react" })
  assert.match(document.sections[0]!.artifacts[0]!.html, /Install @docs-sdk-dev\/react@latest/)
  await assert.rejects(
    compiler.page(page, undefined, { package: "react" }),
    /Expected a scoped package/,
  )
})
