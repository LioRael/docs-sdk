import test from "node:test"
import assert from "node:assert/strict"
import {
  createCompiler,
  createManifest,
  documentMarkdown,
  sectionMarkdown,
} from "@docs-sdk-dev/core"
import { createReader, openPinnedReader } from "@docs-sdk-dev/reader"

const text = [
  "Intro.",
  "",
  "## Install",
  "",
  "Run it.",
  "",
  "```md",
  "## Not a heading",
  "```",
  "",
  "### With bun",
  "",
  "bun add x",
  "",
  "## Configure",
  "",
  "Set colors.",
  "",
].join("\n")
const guide = await createCompiler(async () => ({ text, revision: "r" })).page({
  id: "setup",
  scope: "guide",
  title: "Setup",
  file: "content/setup.md",
})
const manifest = createManifest([guide], "b")
const files = new Map<string, string>([
  [manifest.documents[0]!.markdown, documentMarkdown(guide)],
  ...guide.sections.map(
    (section, index) =>
      [manifest.documents[0]!.sections[index]!.markdown, sectionMarkdown(section)] as [
        string,
        string,
      ],
  ),
])
const reader = createReader(manifest, async (path) => files.get(path)!)
const identity = { scope: "guide", id: "setup" }

test("the manifest lists a section's headings in order", () => {
  assert.deepEqual(manifest.documents[0]!.sections[0]!.headings, [
    { id: "install", text: "Install", depth: 2 },
    { id: "with-bun", text: "With bun", depth: 3 },
    { id: "configure", text: "Configure", depth: 2 },
  ])
})

test("a heading read returns its part of the section, including deeper headings and ignoring fenced code", async () => {
  const install = await reader.read(identity, "body", "install")
  assert.deepEqual(install && "heading" in install ? install.heading : undefined, {
    id: "install",
    text: "Install",
    depth: 2,
  })
  assert.equal(
    install?.markdown,
    "## Install\n\nRun it.\n\n```md\n## Not a heading\n```\n\n### With bun\n\nbun add x\n",
  )
  assert.equal(
    (await reader.read(identity, "body", "with-bun"))?.markdown,
    "### With bun\n\nbun add x\n",
  )
  assert.equal(
    (await reader.read(identity, "body", "configure"))?.markdown,
    "## Configure\n\nSet colors.\n",
  )
})

test("a missing heading or section is null, never another part", async () => {
  assert.equal(await reader.read(identity, "body", "missing"), null)
  assert.equal(await reader.read(identity, "nope", "install"), null)
  assert.match((await reader.read(identity, "body"))!.markdown, /Intro\.[\s\S]*Set colors\./)
})

test("a custom heading id ([#id] after the text) names the anchor and is read like any heading", async () => {
  const source =
    "## Install the CLI [#install]\n\nRun it.\n\n## Again [#install]\n\nTwice.\n\n## Not an id [#two words]\n"
  const page = await createCompiler(async () => ({ text: source, revision: "r" })).page({
    id: "cli",
    scope: "guide",
    title: "CLI",
    file: "content/cli.md",
  })
  const section = page.sections[0]!.artifacts[0]!
  assert.deepEqual(
    section.headings,
    [
      { id: "install", text: "Install the CLI", depth: 2 },
      { id: "install-1", text: "Again", depth: 2 },
      { id: "not-an-id-two-words", text: "Not an id [#two words]", depth: 2 },
    ],
    "repeats are numbered; only word ids are taken",
  )
  assert.match(section.html, /<h2 id="install">Install the CLI<\/h2>/)
  assert.match(sectionMarkdown(page.sections[0]!), /^## Install the CLI$/m)
  const cliManifest = createManifest([page], "b")
  const cliFiles = new Map([
    [cliManifest.documents[0]!.sections[0]!.markdown, sectionMarkdown(page.sections[0]!)],
  ])
  const read = await createReader(cliManifest, async (path) => cliFiles.get(path)!).read(
    { scope: "guide", id: "cli" },
    "body",
    "install",
  )
  assert.equal(read?.markdown, "## Install the CLI\n\nRun it.\n")
})

test("reads preserve multiline setext headings, nested ATX content and quoted heading markers", async () => {
  const first =
    "Install the\nCLI\n---\n\nRun it.\n\n### Options\n\n\u0060\u0060\u0060md\nFake\n---\n\u0060\u0060\u0060"
  const next = "> Configure\n> ---\n>\n> Set colors."
  const text = first + "\n\n" + next
  const page = await createCompiler(async () => ({ text, revision: "r" })).page({
    ...identity,
    title: "Setup",
    file: "setup.md",
  })
  const section = page.sections[0]!
  const manifest = createManifest([page], "b")
  const reader = createReader(manifest, async () => sectionMarkdown(section))
  const [heading] = manifest.documents[0]!.sections[0]!.headings!
  assert.equal((await reader.read(identity, section.id, heading!.id))?.markdown, first + "\n")
  assert.equal((await reader.read(identity, section.id, "configure"))?.markdown, next + "\n")
})

test("a generated footnote label does not enter the published heading index", async () => {
  const text =
    "## Install\n\nRun it.[^note]\n\n## Configure\n\nSet colors.\n\n[^note]: Installation notes."
  const page = await createCompiler(async () => ({ text, revision: "r" })).page({
    ...identity,
    title: "Setup",
    file: "setup.md",
  })
  const section = page.sections[0]!
  const manifest = createManifest([page], "b")
  const reader = createReader(manifest, async () => sectionMarkdown(section))
  const html = section.artifacts[0]!.html
  assert.match(html, /aria-describedby="user-content-footnote-label"/)
  assert.match(html, /<h2 class="sr-only" id="user-content-footnote-label">Footnotes<\/h2>/)
  assert.deepEqual(
    manifest.documents[0]!.sections[0]!.headings?.map((heading) => heading.id),
    ["install", "configure"],
  )
  assert.equal(
    (await reader.read(identity, section.id, "install"))?.markdown,
    "## Install\n\nRun it.[^note]\n",
  )
})

test("heading reads keep anchor positions and section boundaries around unanchored headings", async () => {
  const text =
    "## Install\n\nRun it.\n\n## 🎉\n\nCelebration.\n\n## 🎉 [#celebrate]\n\nNamed celebration.\n\n## Configure\n\nSet colors."
  const page = await createCompiler(async () => ({ text, revision: "r" })).page({
    ...identity,
    title: "Setup",
    file: "setup.md",
  })
  const section = page.sections[0]!
  const manifest = createManifest([page], "b")
  const reader = createReader(manifest, async () => sectionMarkdown(section))
  assert.deepEqual(
    manifest.documents[0]!.sections[0]!.headings?.map((heading) => heading.id),
    ["install", "celebrate", "configure"],
  )
  assert.doesNotMatch(section.artifacts[0]!.html, /data-docs-heading-index/)
  assert.equal(
    (await reader.read(identity, section.id, "install"))?.markdown,
    "## Install\n\nRun it.\n",
  )
  assert.equal(
    (await reader.read(identity, section.id, "celebrate"))?.markdown,
    "## 🎉\n\nNamed celebration.\n",
  )
  assert.equal(
    (await reader.read(identity, section.id, "configure"))?.markdown,
    "## Configure\n\nSet colors.\n",
  )
})

test("publications without heading offsets ask for a rebuild before loading Markdown", async () => {
  const old = structuredClone(manifest)
  delete old.documents[0]!.sections[0]!.headingRanges
  const reader = createReader(old, async () => {
    assert.fail("A missing heading index must be reported before loading content")
  })
  await assert.rejects(reader.read(identity, "body", "configure"), {
    code: "DOCS_HEADING_INDEX_MISSING",
  })
})

test("heading positions combine a titled template section's Markdown and MDX fragments", async () => {
  const compiler = createCompiler(async () => ({ text: "", revision: "r" }))
  const [doc] = await compiler.collection(
    {
      id: "help",
      scope: identity.scope,
      template: {
        id: "help",
        source: "help.ts",
        sections: [
          {
            id: "body",
            title: "Guide",
            build: () => [
              { markdown: "### 🎉\n\nCelebration." },
              {
                source: "details.mdx",
                markdown:
                  "<Callout>\n\nNote\n\n</Callout>\n\n### Details [#setup]\n\nRun the setup command.",
              },
              { markdown: "### Review\n\nCheck the output." },
            ],
          },
        ],
      },
    },
    [{ id: identity.id, title: "Setup", data: {} }],
    { definitionRevision: "r" },
  )
  const section = doc!.sections[0]!
  const manifest = createManifest([doc!], "b")
  const reader = createReader(manifest, async () => sectionMarkdown(section))
  assert.equal(
    (await reader.read(identity, section.id, "setup"))?.markdown,
    "### Details\n\nRun the setup command.\n",
  )
  assert.equal(
    (await reader.read(identity, section.id, "review"))?.markdown,
    "### Review\n\nCheck the output.\n",
  )
})

test("a small heading on a mounted, large page reads only its inventoried chunk", async () => {
  const { writeSectionMarkdown } = await import("../packages/node/src/section-markdown.ts")
  const { mountMarkdown } = await import("../packages/node/src/site-mount.ts")
  const source =
    "## Introduction\n\n[Docs](/guide/). " +
    "Text. ".repeat(6000) +
    "\n\n## Short\n\nRead [Setup](/guide/setup/)."
  const page = await createCompiler(async () => ({ text: source, revision: "r" })).page({
    ...identity,
    title: "Setup",
    file: "setup.md",
  })
  const project = (text: string) => mountMarkdown(text, "/manual")
  const manifest = createManifest([page], "b", project)
  const target = manifest.documents[0]!.sections[0]!
  const artifacts = new Map<string, string>()
  await writeSectionMarkdown(
    target,
    project(sectionMarkdown(page.sections[0]!)),
    async (path, value) => {
      artifacts.set(path, value)
    },
  )
  const fetched: string[] = []
  const reader = createReader(manifest, async (path) => {
    fetched.push(path)
    return artifacts.get(path)!
  })
  assert.equal(
    (await reader.read(identity, target.id, "short"))?.markdown,
    "## Short\n\nRead [Setup](/manual/guide/setup/).\n",
  )
  assert.deepEqual(fetched, [target.headingFiles?.[1]])
  assert.ok(artifacts.get(fetched[0]!)!.length < 64)
})

test("a sealed publication reuses exact heading bytes without widening reads or selectors", async (t) => {
  const { mkdir, mkdtemp, readFile, rm, writeFile } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { dirname, join } = await import("node:path")
  const { digest, sealArtifacts } = await import("../packages/node/src/artifacts.ts")
  const { publishDimensions } = await import("../packages/node/src/published-dimensions.ts")
  const { createHeadingMarkdownWriter, writeDocumentMarkdown } =
    await import("../packages/node/src/section-markdown.ts")
  const directory = await mkdtemp(join(tmpdir(), "docs-heading-content-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const project = (text: string) => text.replaceAll("\n", "\r\n")
  const documents = await Promise.all(
    ["first", "second", "different", "conditional"].map(async (id) => {
      const text =
        `## ${id}\n\n` +
        "Intro. ".repeat(5200) +
        "\n\n## Short\n\n梨🍐\n\n" +
        (id === "different" ? "A different line." : "Same line.")
      const compiler = createCompiler(async () => ({ text, revision: id }))
      const page = await compiler.page({ ...identity, id, title: id, file: `${id}.md` })
      if (id === "conditional") page.when = { audience: "advanced" }
      return page
    }),
  )
  const publication = createManifest(documents, "headings", project)
  publishDimensions(publication, {
    dimensionDeclarations: [
      {
        owner: { kind: "project" },
        source: "docs.config.ts",
        definitions: {
          audience: { kind: "preference", values: ["default", "advanced"], default: "default" },
        },
      },
    ],
  })
  const written = new Set<string>()
  async function write(path: string, text: string) {
    assert.ok(!written.has(path), `Duplicate write for ${path}`)
    written.add(path)
    const target = join(directory, path)
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, text, { flag: "wx" })
  }
  const writeHeading = createHeadingMarkdownWriter(write)
  await Promise.all(
    documents.map((document, index) =>
      writeDocumentMarkdown(
        publication.documents[index]!,
        document,
        write,
        project,
        undefined,
        writeHeading,
      ),
    ),
  )
  const [first, second, different, conditional] = publication.documents
  const heading = first!.sections[0]!.headingFiles![1]!
  const otherHeading = different!.sections[0]!.headingFiles![1]!
  assert.equal(second!.sections[0]!.headingFiles?.[1], heading)
  assert.equal(conditional!.sections[0]!.headingFiles?.[1], heading)
  assert.notEqual(otherHeading, heading)
  assert.equal([...written].filter((path) => path.startsWith("content/heading--/")).length, 2)

  await write("manifest.json", JSON.stringify(publication))
  const { inventory, revision } = await sealArtifacts(directory, "headings")
  const expected = Buffer.from("## Short\r\n\r\n梨🍐\r\n\r\nSame line.\n")
  assert.deepEqual(await readFile(join(directory, heading)), expected)
  assert.deepEqual(inventory.files[heading], { bytes: expected.length, sha256: digest(expected) })
  assert.equal(
    heading,
    `content/heading--/${Buffer.from(digest(expected), "hex").toString("base64url")}.md`,
  )
  const fetched: string[] = []
  const { reader } = await openPinnedReader(revision, {
    sha256: digest,
    readBytes: (path) => {
      fetched.push(path)
      return readFile(join(directory, path))
    },
  })
  fetched.length = 0
  assert.equal(await reader.read(conditional!.identity, "body", "short"), null)
  assert.equal(await reader.read(first!, "body", "short"), null, "a foreign page handle is invalid")
  assert.deepEqual(fetched, [])
  for (const page of [first!, second!])
    assert.equal((await reader.read(page.identity, "body", "short"))?.markdown, expected.toString())
  assert.deepEqual(fetched, [heading, heading])
  assert.equal(
    (await reader.read(conditional!.identity, "body", "short", { audience: "advanced" }))?.markdown,
    expected.toString(),
  )
  await writeFile(join(directory, heading), expected.toString().replace("Same", "Edit"))
  await assert.rejects(reader.read(first!.identity, "body", "short"), {
    code: "DOCS_ARTIFACT_INTEGRITY",
  })
})

test("incremental manifest indexes match a clean build across source and deployment-prefix changes", async () => {
  const { createManifestBuilder } = await import("@docs-sdk-dev/core")
  const { mountMarkdown } = await import("../packages/node/src/site-mount.ts")
  const cached = createManifestBuilder()
  for (const [prefix, text] of [
    ["", "Read this."],
    ["/manual", "Read this."],
    ["/manual", "Changed."],
    ["", ""],
  ]) {
    const compiler = createCompiler(async () => ({
      text: "## A\n\n[Setup](/setup/)\n\n## Next\n\n" + text,
      revision: text,
    }))
    const page = await compiler.page({ ...identity, title: "Setup", file: "setup.md" })
    const mounted = (text: string) => (prefix ? mountMarkdown(text, prefix) : text)
    assert.deepEqual(cached([page], "b", mounted), createManifest([page], "b", mounted))
  }
})

test("fresh and disk-loaded Markdown projections agree on heading offsets", async () => {
  for (const source of [
    "\n\n## Header\n\n> ### Quote\n\nText.\n",
    "  ## Indented\n\n## 📚 [#books]\n",
    "## Title\r\n\r\nText.",
  ]) {
    const page = await createCompiler(async () => ({ text: source, revision: "r" })).page({
      ...identity,
      title: "Setup",
      file: "setup.md",
    })
    assert.deepEqual(createManifest([page], "r"), createManifest([structuredClone(page)], "r"))
  }
})

test("an exact API symbol stays on its heading even without separate heading files", async () => {
  const { readContextExcerpt } = await import("../packages/node/src/context-excerpt.ts")
  const text = [
    "### CreateProject",
    "",
    "A starter framework example with a TypeScript type. It references `StarterFramework`.",
    "",
    "### StarterFramework",
    "",
    "```ts",
    'export type StarterFramework = "solid" | "react" | "next"',
    "```",
  ].join("\n")
  const guide = await createCompiler(async () => ({ text, revision: "r" })).page({
    ...identity,
    title: "Starter API",
    file: "content/starter.md",
  })
  const manifest = createManifest([guide], "b")
  const page = manifest.documents[0]!
  const section = page.sections[0]!
  assert.ok(section.headingRanges?.length)
  assert.equal(section.headingFiles, undefined)
  const reader = createReader(manifest, async () => sectionMarkdown(guide.sections[0]!))
  for (const query of [
    "StarterFramework",
    "What does the StarterFramework TypeScript type contain?",
  ]) {
    const excerpt = await readContextExcerpt(reader, page, section, query, "starterframework", "en")
    assert.equal(excerpt?.heading, "starterframework")
    assert.match(excerpt?.markdown ?? "", /export type StarterFramework/)
    assert.doesNotMatch(excerpt?.markdown ?? "", /A starter framework example/)
  }
})
