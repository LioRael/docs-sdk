import { inlineSource } from "@docs-sdk-dev/core/sources"
import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import {
  buildSemanticIndex,
  createCompiler,
  createManifest,
  DocsError,
  documentMarkdown,
  markdown,
  type Entry,
  type Template,
} from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { checkContracts } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const files: Record<string, string> = {
  "notes/raw.md":
    "Intro.\n\n<details><summary>More</summary>Hidden text</details>\n\nLine one<br>line two<br class=legacy>line three.\n",
  "notes/plain.md": "Only **Markdown** here.\n",
}
const read = async (path: string) => ({ text: files[path]!, revision: digest(files[path]!) })
const template = defineTemplate<{ note: string }>({
  id: "t",
  source: "t.ts",
  sections: [
    { id: "overview", build: ({ data }) => ({ file: data.note }) },
    {
      id: "preview",
      title: "Preview",
      build: () => ({
        ...markdown("Try it."),
        example: { id: "Widget", source: "examples/widget.tsx" },
      }),
    },
  ],
})
const collection = defineCollection({
  id: "c",
  scope: "guide",
  template,
  from: inlineSource<never>([]),
})
const compile = (note: string) =>
  createCompiler(read).collection(collection, [{ id: "page", title: "Page", data: { note } }], {
    definitionRevision: "d",
  })

test("generated documents can insert hand-written sections beside inherited sections", async () => {
  const shared = {
    sections: {
      review: {
        position: { before: "preview" },
        title: "Review",
        replace: markdown("Review the output."),
      },
    },
  }
  const entry: Entry<{ note: string }> = {
    id: "page",
    title: "Page",
    data: { note: "notes/plain.md" },
    sections: {
      review: { after: markdown("Keep this checklist nearby.") },
      followup: { position: { after: "review" }, replace: markdown("Try another input.") },
    },
  }
  const [page] = await createCompiler(read).collection(collection, [entry], {
    definitionRevision: "d",
    config: shared,
  })
  assert.deepEqual(
    page?.sections.map(({ id }) => id),
    ["overview", "review", "followup", "preview"],
  )
  assert.match(
    documentMarkdown(page!),
    /Review the output\.[\s\S]*Keep this checklist nearby\.[\s\S]*Try another input\./,
  )
  await assert.rejects(
    createCompiler(read).collection(
      collection,
      [
        {
          ...entry,
          sections: { followup: { position: { after: "missing" }, replace: markdown("Invalid.") } },
        },
      ],
      { definitionRevision: "d", config: shared },
    ),
    { code: "DOCS_TEMPLATE_INVALID_CONFIG" },
  )
})

test("footnotes link to the correct note and each reference when template fragments reuse a label", async () => {
  const sharedNote = (name: string) =>
    `${name} uses a note.[^shared] Again.[^shared]\n\n[^shared]: ${name} only.`
  const template = defineTemplate({
    id: "notes",
    source: "notes.ts",
    sections: [
      { id: "first", build: () => [markdown(sharedNote("Alpha")), markdown(sharedNote("Beta"))] },
      { id: "second", build: () => markdown(sharedNote("Gamma")) },
    ],
  })
  const collection = defineCollection({
    id: "notes",
    scope: "guide",
    template,
    from: inlineSource<never>([]),
  })
  const [page] = await createCompiler(read).collection(
    collection,
    [{ id: "notes", title: "Notes", data: {} }],
    { definitionRevision: "d" },
  )
  const artifacts = page!.sections.flatMap((section) => section.artifacts)
  const allIds = artifacts.flatMap((artifact) =>
    [...artifact.html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]),
  )
  assert.equal(new Set(allIds).size, allIds.length)
  for (const [index, artifact] of artifacts.entries()) {
    const ownIds = new Set([...artifact.html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]))
    const pointers = [...artifact.html.matchAll(/\b(href|aria-describedby)="(#?)([^"]+)"/g)]
    assert.equal(pointers.length, 6)
    for (const [, , , id] of pointers) assert.ok(ownIds.has(id), id)
    assert.match(artifact.html, new RegExp(`${["Alpha", "Beta", "Gamma"][index]} only\\.`))
  }

  const { parseContentMarkdown, projectContent } = await import("@docs-sdk-dev/core/content")
  const compiled = projectContent(parseContentMarkdown(documentMarkdown(page!)).content)
  const notes = [...compiled.html.matchAll(/<li id="[^"]+">\s*<p>(\w+) only\./g)].map(
    (match) => match[1],
  )
  assert.deepEqual(notes, ["Alpha", "Beta", "Gamma"])
})

test("footnote IDs keep repeated references distinct from other labels", async () => {
  const { parseContentMarkdown, projectContent } = await import("@docs-sdk-dev/core/content")
  const source =
    "First[^note], again[^note], second[^note-2], third[^注].\n\n[^note]: First note.\n\n[^note-2]: Second note.\n\n[^注]: Third note."
  const { html, markdown } = projectContent(parseContentMarkdown(source).content)
  assert.equal(markdown, source)
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1])
  assert.equal(new Set(ids).size, ids.length)
  const references = [...html.matchAll(/\bhref="#([^"]+)"/g)].map((match) => match[1])
  assert.equal(references.length, 8)
  assert.ok(references.every((id) => ids.includes(id)))
})

test("raw HTML is reported as a web loss with its line, and inline HTML counts too", async () => {
  const [document] = await compile("notes/raw.md")
  const artifact = document!.sections[0]!.artifacts[0]!
  assert.doesNotMatch(
    artifact.html,
    /Hidden text/,
    "the sanitizer still removes it from web output",
  )
  assert.match(artifact.html, /Line one<br>line twoline three/)
  assert.match(artifact.markdown, /Hidden text/, "Markdown keeps it")
  assert.deepEqual(
    artifact.losses!.map((loss) => [loss.target, loss.kind, loss.severity, loss.source, loss.line]),
    [
      ["web", "raw-html", "warning", "notes/raw.md", 3],
      ["web", "raw-html", "warning", "notes/raw.md", 5],
    ],
    "the details block and the attributed break each report one loss",
  )
})

test("interactive examples are an info loss for Markdown, and the manifest lists losses per section", async () => {
  const [document] = await compile("notes/plain.md")
  assert.equal(
    document!.sections[0]!.artifacts[0]!.losses,
    undefined,
    "plain Markdown loses nothing",
  )
  const manifest = createManifest([document!], "b")
  assert.deepEqual(
    manifest.documents[0]!.losses!.map((loss) => [
      loss.section,
      loss.target,
      loss.kind,
      loss.severity,
      loss.source,
    ]),
    [["preview", "markdown", "interactive-example", "info", "examples/widget.tsx"]],
  )
})

test("template contracts require associated entities and reject warnings only on declared targets", async () => {
  const strictTemplate = {
    ...template,
    contract: { entityType: "api", requiredProjections: ["web", "markdown"] as const },
  }
  const entities = [
    { type: "api", id: "api:guide/page", data: {}, provenance: [{ source: "api.json" }] },
  ]
  const entry = {
    id: "page",
    title: "Page",
    source: "entry.ts",
    data: { note: "notes/plain.md" },
    entities,
  }
  const compileEntry = (spec: Template<{ note: string }>, input: Entry<{ note: string }>) =>
    createCompiler(read).collection({ ...collection, template: spec }, [input], {
      definitionRevision: "d",
    })

  const [document] = await compileEntry(strictTemplate, entry)
  assert.equal(document?.sections[1]?.artifacts[0]?.losses?.[0]?.severity, "info")
  await assert.rejects(
    compileEntry(strictTemplate, { ...entry, entities: [{ ...entities[0]!, type: "schema" }] }),
    (error: unknown) =>
      error instanceof DocsError &&
      error.code === "DOCS_TEMPLATE_INVALID_CONFIG" &&
      error.location.source === "entry.ts" &&
      error.location.field === "entities",
  )
  const lossy = { ...entry, data: { note: "notes/raw.md" } }
  await assert.rejects(compileEntry(strictTemplate, lossy), (error: unknown) => {
    if (!(error instanceof DocsError) || error.code !== "DOCS_PROJECTION_MISSING") return false
    assert.deepEqual(error.location, {
      source: "notes/raw.md",
      line: 3,
      section: "overview",
      document: document!.key,
    })
    return true
  })
  await compileEntry({ ...strictTemplate, contract: { requiredProjections: ["markdown"] } }, lossy)
  const [replacement] = await compileEntry(strictTemplate, {
    id: entry.id,
    title: entry.title,
    replace: { file: "notes/raw.md" },
  })
  assert.equal(replacement?.mode, "replacement")
})

test("projection-complete flags warnings with their location, ignores deliberate reductions, and is configurable", async () => {
  const check = async (note: string, config = {}) => {
    const { index } = buildSemanticIndex(await compile(note), { digest })
    return checkContracts(index, createSemanticReader(index), { config })
  }
  assert.equal(
    (await check("notes/plain.md")).findings.length,
    0,
    "an interactive example is not a finding",
  )
  const lossy = await check("notes/raw.md")
  assert.deepEqual(
    lossy.findings.map((finding) => [finding.contract, finding.severity, finding.entity]),
    [["projection-complete", "warning", "section:guide/page#overview"]],
  )
  assert.match(lossy.findings[0]!.message, /^web at notes\/raw\.md:3: Raw HTML "<details>/)
  assert.equal(lossy.status, "pass", "a warning does not fail")
  assert.equal(
    (await check("notes/raw.md", { "projection-complete": { severity: "error" } })).status,
    "fail",
  )
  const waived = await check("notes/raw.md", {
    "projection-complete": {
      exceptions: [
        {
          entity: "section:guide/page#overview",
          reason: "Legacy note; the details block is decorative.",
        },
      ],
    },
  })
  assert.deepEqual([waived.status, waived.summary.waived], ["pass", 1])
})

test("typed Callouts and Steps project to every target; other forms stay unsupported", async () => {
  const { documentMarkdown, DocsError } = await import("@docs-sdk-dev/core")
  const page = async (text: string) =>
    createCompiler(async () => ({ text, revision: "r" })).page({
      scope: "guide",
      id: "p",
      title: "P",
      file: "p.mdx",
    })
  const document = await page(
    '<Steps>\n<Step>Pick colors.</Step>\n<Step>\nSet the **variables**.\n</Step>\n</Steps>\n\n<Callout type="warn">\nRestart.\n</Callout>\n\n<Callout title="Heads up">\nRead.\n</Callout>\n',
  )
  assert.equal(
    documentMarkdown(document),
    "# P\n\n1. Pick colors.\n2. Set the **variables**.\n\n> **Warning**\n>\n> Restart.\n\n> **Heads up**\n>\n> Read.\n",
  )
  assert.match(
    document.sections[0]!.artifacts[0]!.html,
    /<ol data-docs-steps="">\n<li>Pick colors\.<\/li>\n<li>Set the <strong>variables<\/strong>\.<\/li>\n<\/ol>/,
  )
  assert.match(
    document.sections[0]!.artifacts[0]!.html,
    /<blockquote data-docs-callout="" role="note" data-docs-callout-type="warning">[\s\S]*Restart\./,
  )
  const adjacent = await page("<Steps>\n<Step>One.</Step>\n<Step>Two.</Step>\n</Steps>\n")
  assert.equal(
    documentMarkdown(adjacent),
    "# P\n\n1. One.\n2. Two.\n",
    "one-line steps on adjacent lines",
  )
  for (const text of [
    '<Callout type="weird">\nNo.\n</Callout>\n',
    "<Callout type={kind}>\nNo.\n</Callout>\n",
    "<Steps>\n<Other />\n</Steps>\n",
  ])
    await assert.rejects(
      page(text),
      (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
      text,
    )
})

test("Markdown callouts, steps and code group shorthand use the existing semantic projections", async () => {
  const { documentMarkdown } = await import("@docs-sdk-dev/core")
  const sample = [
    "> [!WARNING]",
    "> Restart **now**.",
    "",
    "> [!STEPS]",
    ">",
    "> 1. Pick colors.",
    "> 2. Set variables.",
    "",
    "> [!CODEGROUP]",
    ">",
    '> ```sh title="npm"',
    "> npm install",
    "> ```",
    ">",
    '> ```sh title="Bun"',
    "> bun install",
    "> ```",
    "",
    "> [!NOTE] on a line with text stays a quote.",
  ].join("\n")
  const document = await createCompiler(async () => ({ text: sample, revision: "r" })).page({
    scope: "guide",
    id: "projections",
    title: "Projections",
    file: "projections.md",
  })
  const [artifact] = document.sections[0]!.artifacts
  assert.match(
    artifact!.html,
    /data-docs-callout="" role="note" data-docs-callout-type="warning">[\s\S]*Warning[\s\S]*<strong>now<\/strong>/,
  )
  assert.match(artifact!.html, /<p data-docs-callout-title=""><strong>Warning<\/strong><\/p>/)
  assert.match(artifact!.html, /<ol data-docs-steps="">[\s\S]*Pick colors/)
  assert.match(artifact!.html, /data-docs-code-tabs=""[\s\S]*bun install/)
  assert.match(documentMarkdown(document), /> \*\*Warning\*\*[\s\S]*1\. Pick colors\./)
  assert.match(artifact!.html, /<blockquote>\s*<p>\[!NOTE\] on a line with text stays a quote/)
})

test("Tabs keep every panel as a labelled list item; only literal item lists are accepted", async () => {
  const { documentMarkdown, DocsError } = await import("@docs-sdk-dev/core")
  const page = async (text: string) =>
    createCompiler(async () => ({ text, revision: "r" })).page({
      scope: "guide",
      id: "t",
      title: "T",
      file: "t.mdx",
    })
  const document = await page(
    '<Tabs items={["npm", "bun"]}>\n  <Tab value="npm">npm install toolkit</Tab>\n  <Tab value="bun">bun add toolkit</Tab>\n</Tabs>\n',
  )
  assert.equal(
    documentMarkdown(document),
    "# T\n\n* **npm**\n\n  npm install toolkit\n\n* **bun**\n\n  bun add toolkit\n",
  )
  assert.match(
    document.sections[0]!.artifacts[0]!.html,
    /<li>\n<p><strong>npm<\/strong><\/p>\n<p>npm install toolkit<\/p>\n<\/li>/,
  )
  const positional =
    "<Tabs items={['npm', 'bun',]}>\n<Tab>npm install toolkit</Tab>\n<Tab>bun add toolkit</Tab>\n</Tabs>"
  assert.equal(documentMarkdown(await page(positional)), documentMarkdown(document))
  for (const items of ["['npm']", "['npm', ...other]", "['npm', makeLabel()]", "['npm', ,]"])
    await assert.rejects(
      page(positional.replace("['npm', 'bun',]", items)),
      (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
    )
  for (const text of [
    '<Tabs items={names}>\n<Tab value="a">x</Tab>\n</Tabs>\n',
    "<Tabs>\n<Tab>Unlabelled</Tab>\n</Tabs>\n",
  ])
    await assert.rejects(
      page(text),
      (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
      text,
    )
})

test("Cards project to a list of links and Accordions to labelled panels; expression attributes stay unsupported", async () => {
  const { documentMarkdown, DocsError, inspectMdx } = await import("@docs-sdk-dev/core")
  const page = async (text: string) =>
    createCompiler(async () => ({ text, revision: "r" })).page({
      scope: "guide",
      id: "c",
      title: "C",
      file: "c.mdx",
    })
  const cards =
    '<Cards>\n  <Card title="Install" href="/guide/install/" description="Add the package." />\n  <Card title="Theming" href="/guide/theming/">Colors and fonts.</Card>\n  <Card title="Later" />\n</Cards>\n'
  const document = await page(cards)
  assert.match(
    document.sections[0]!.artifacts[0]!.html,
    /Install<\/a><span data-docs-card-description=""> Add the package\.<\/span>/,
  )
  assert.equal(
    documentMarkdown(document),
    "# C\n\n* [Install](/guide/install/) — Add the package.\n\n* [Theming](/guide/theming/)\n\n  Colors and fonts.\n\n* **Later**\n",
  )
  assert.deepEqual(
    document.sections[0]!.artifacts[0]!.links?.map((link) => link.url),
    ["/guide/install/", "/guide/theming/"],
  )
  const accordions = await page(
    '<Accordions type="single">\n<Accordion title="Can I self-host?">\nYes, it is **static**.\n</Accordion>\n<Accordion title="Is there a CLI?" id="cli">Yes.</Accordion>\n</Accordions>\n',
  )
  assert.match(
    accordions.sections[0]!.artifacts[0]!.html,
    /<details name="user-content-docs-disclosure-0">\s*<summary><strong>Can I self-host\?<\/strong><\/summary>/,
  )
  assert.deepEqual(accordions.sections[0]!.artifacts[0]!.anchors, ["cli"])
  const { brokenLinks, duplicateAnchors } = await import("@docs-sdk-dev/core")
  const implicit = await page(
    '<Accordions>\n<Accordion title="One" id="one">First.</Accordion>\n</Accordions>\n\n[Read](#one)',
  )
  assert.match(implicit.sections[0]!.artifacts[0]!.html, /data-docs-accordions="single"/)
  assert.deepEqual(brokenLinks([implicit]), [])
  const duplicate = await page(
    '## One\n\n<Accordions type="multiple">\n<Accordion title="One" id="one">First.</Accordion>\n</Accordions>',
  )
  assert.match(duplicate.sections[0]!.artifacts[0]!.html, /data-docs-accordions="multiple"/)
  assert.deepEqual(
    duplicateAnchors([duplicate]).map((item) => item.anchor),
    ["one"],
  )
  assert.equal(
    documentMarkdown(accordions),
    "# C\n\n* **Can I self-host?**\n\n  Yes, it is **static**.\n\n* **Is there a CLI?**\n\n  Yes.\n",
  )
  assert.deepEqual(
    inspectMdx(cards).map((item) => [item.name, item.supported]),
    [
      ["Cards", true],
      ["Card", true],
      ["Card", true],
      ["Card", true],
    ],
  )
  for (const text of [
    '<Cards>\n<Card title="A" icon={<Icon />} />\n</Cards>\n',
    '<Cards>\n<Card href="/a/" />\n</Cards>\n',
    '<Accordions type="other">\n<Accordion title="A">A.</Accordion>\n</Accordions>\n',
    "<Accordions>\n<Accordion>Untitled</Accordion>\n</Accordions>\n",
    '<Cards columns="2">\n<Card title="A" />\n</Cards>\n',
  ]) {
    await assert.rejects(
      page(text),
      (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
      text,
    )
    assert.equal(inspectMdx(text)[0]!.supported, false, text)
  }
})

test("Files trees project to nested lists of folders and files", async () => {
  const { documentMarkdown, DocsError, inspectMdx } = await import("@docs-sdk-dev/core")
  const page = async (text: string) =>
    createCompiler(async () => ({ text, revision: "r" })).page({
      scope: "guide",
      id: "f",
      title: "F",
      file: "f.mdx",
    })
  const tree =
    '<Files>\n  <Folder name="app" defaultOpen>\n    <File name="layout.tsx" />\n    <Folder name="docs"><File name="page.mdx" /></Folder>\n  </Folder>\n  <File name="package.json" />\n</Files>\n'
  const files = await page(tree)
  const html = files.sections[0]!.artifacts[0]!.html
  assert.match(html, /<ul data-docs-file-list="" role="list">/)
  assert.match(html, /<li><details open>\s*<summary><code>app\/<\/code><\/summary>\s*<ul>/)
  assert.match(html, /<li><details>\s*<summary><code>docs\/<\/code><\/summary>/)
  const empty = await page('<Files>\n  <Folder name="drafts" defaultOpen />\n</Files>\n')
  assert.match(
    empty.sections[0]!.artifacts[0]!.html,
    /<li data-docs-empty-folder=""><code>drafts\/<\/code><\/li>/,
  )
  assert.equal(documentMarkdown(empty), "# F\n\n* `drafts/`\n")
  const closed = await page(tree.replace("defaultOpen", 'defaultOpen="false"'))
  assert.doesNotMatch(closed.sections[0]!.artifacts[0]!.html, /<details open/)
  assert.equal(
    documentMarkdown(files),
    "# F\n\n* `app/`\n  * `layout.tsx`\n  * `docs/`\n    * `page.mdx`\n* `package.json`\n",
  )
  assert.deepEqual(
    inspectMdx(tree).map((item) => [item.name, item.supported]),
    [
      ["Files", true],
      ["Folder", true],
      ["File", true],
      ["Folder", true],
      ["File", true],
      ["File", true],
    ],
  )
  for (const text of [
    "<Files>\n<File />\n</Files>\n",
    '<Files>\n<File name="a" icon={<Icon />} />\n</Files>\n',
    '<Files>\n<Folder name="a">\nSome prose.\n</Folder>\n</Files>\n',
    '<Files>\n<Other name="a" />\n</Files>\n',
  ]) {
    await assert.rejects(
      page(text),
      (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
      text,
    )
    assert.equal(inspectMdx(text)[0]!.supported, false, text)
  }
})

test("TypeTable reads a literal object into a props table, without evaluating anything", async () => {
  const { documentMarkdown, DocsError, inspectMdx } = await import("@docs-sdk-dev/core")
  const page = async (text: string) =>
    createCompiler(async () => ({ text, revision: "r" })).page({
      scope: "guide",
      id: "t",
      title: "T",
      file: "t.mdx",
    })
  const table =
    "<TypeTable type={{\n  size: { description: \"Visual size.\", type: \"'sm' | 'lg'\", default: '\"sm\"' },\n" +
    '  \'on-press\': { type: `() => void`, required: true },\n  small: { type: "boolean", deprecated: true, description: "Use size." },\n}} />\n'
  const document = await page(table)
  const html = document.sections
    .flatMap((section) => section.artifacts.map((artifact) => artifact.html))
    .join("")
  assert.match(html, /<table[^>]*data-docs-type-table/)
  assert.match(html, /data-docs-type-field="required">Yes<\/td>/)
  assert.match(html, /data-docs-type-field="description">Visual size\.<\/td>/)
  // Compared with runs of spaces collapsed; the serializer pads columns to equal width.
  assert.equal(
    documentMarkdown(document).replace(/ {2,}/g, " "),
    "# T\n\n| Prop | Type | Required | Default | Description |\n" +
      "| ---------- | -------------- | -------- | ------- | ------------------------- |\n" +
      "| `size` | `'sm' \\| 'lg'` | No | `\"sm\"` | Visual size. |\n" +
      "| `on-press` | `() => void` | Yes | | |\n" +
      "| `small` | `boolean` | No | | **Deprecated.** Use size. |\n",
  )
  assert.deepEqual(
    inspectMdx(table).map((item) => [item.name, item.supported]),
    [["TypeTable", true]],
  )
  for (const text of [
    "<TypeTable type={props} />\n",
    "<TypeTable type={{ ...base }} />\n",
    "<TypeTable type={{ a: load() }} />\n",
    "<TypeTable type={{ a: { type: `${t}` } }} />\n",
    '<TypeTable type={{ a: { color: "red" } }} />\n',
    '<TypeTable type={{ a: { required: "yes" } }} />\n',
    '<TypeTable type={{ [key]: { type: "x" } }} />\n',
    '<TypeTable type="x" />\n',
  ]) {
    await assert.rejects(
      page(text),
      (error: unknown) => error instanceof DocsError && error.code === "DOCS_PROJECTION_MISSING",
      text,
    )
    assert.equal(inspectMdx(text)[0]!.supported, false, text)
  }
})

test("bounded projection reuse evicts the least recently read entry", async () => {
  const { createProjectionCache } = await import("@docs-sdk-dev/core")
  assert.throws(() => createProjectionCache(0), RangeError)
  const cache = createProjectionCache(2)
  const compiler = createCompiler(async (file) => ({ text: file, revision: file }), cache)
  const page = (id: string) => compiler.page({ scope: "guide", id, title: id, file: id + ".md" })
  for (const id of ["one", "two", "one", "three", "one", "two"]) await page(id)
  assert.deepEqual(cache.stats(), { hits: 2, misses: 4, size: 2 })
})

test("warming a projection with an allowed component cannot bypass scoped component restrictions", async () => {
  const { componentRegistry, createProjectionCache, defineComponent } =
    await import("@docs-sdk-dev/core")
  const render = componentRegistry([
    defineComponent({
      name: "PrivateNote",
      markdown: () => "Scoped note.",
    }),
  ])
  const file = "guide/entry.mdx"
  const read = async () => ({ text: "<PrivateNote />", revision: "r" })
  const options = { components: render, componentsRevision: "registry" }
  const warm = createCompiler(read, createProjectionCache(), undefined, options)
  const cold = createCompiler(read, createProjectionCache(), undefined, options)
  const input = { scope: "guide", id: "entry", title: "Entry", file }
  const allowed = await warm.page({ ...input, scopedComponents: ["PrivateNote"] })
  assert.match(allowed.sections[0]!.artifacts[0]!.markdown, /Scoped note/)
  const forbidden = { ...input, scopedComponents: [] }
  await assert.rejects(cold.page(forbidden), { code: "DOCS_PROJECTION_MISSING" })
  await assert.rejects(warm.page(forbidden), { code: "DOCS_PROJECTION_MISSING" })
})

test("nested MDX follows the migration rule and locates static reductions in the published manifest", async () => {
  const { inspectMdx } = await import("@docs-sdk-dev/core")
  const { parseContentMdx, projectContent } = await import("@docs-sdk-dev/core/content")
  const file = "guide/gates.mdx"
  const source = [
    "2. Check the gate.",
    "",
    '   > <Callout title="Opening">',
    "   >",
    "   > <CodeGroup>",
    "   >",
    "   > ```sh",
    "   > gate open",
    "   > ```",
    "   >",
    "   > </CodeGroup>",
    "   >",
    "   > </Callout>",
    "",
    "   Keep the receipt[^note].",
    "",
    '[^note]: <Callout title="Receipt">',
    "",
    "    Save the **number**.",
    "",
    "    </Callout>",
  ].join("\n")
  assert.ok(inspectMdx(source).every((item) => item.supported))
  const page = (text: string) =>
    createCompiler(async () => ({ text, revision: digest(text) })).page({
      scope: "guide",
      id: "gates",
      title: "Gates",
      file,
    })
  const document = await page(source)
  const artifact = document.sections[0]!.artifacts[0]!
  assert.match(
    artifact.html,
    /<ol start="2">[\s\S]*<blockquote data-docs-callout="" role="note">[\s\S]*data-docs-tabs="panels"[\s\S]*gate open/,
  )
  assert.match(artifact.html, /data-footnotes[\s\S]*<strong>number<\/strong>/)
  const entries = createManifest([document], "release").documents[0]!.losses!
  assert.deepEqual(
    entries.map((item) => [item.source, item.line, item.kind, item.severity]),
    [3, 5, 17].map((line) => [file, line, "mdx-component", "info"]),
  )
  const aliased = source.replaceAll("Callout", "Notice")
  const parsed = parseContentMdx(aliased, { file, aliases: new Map([["Notice", "Callout"]]) })
  assert.deepEqual(
    parsed.losses.map((loss) => [loss.line, loss.message]),
    [
      [3, "<Notice> uses its static content projection."],
      [5, "<CodeGroup> uses its static content projection."],
      [17, "<Notice> uses its static content projection."],
    ],
  )
  assert.equal(
    aliased.slice(parsed.ranges[0]!.start, parsed.ranges[0]!.end),
    aliased.split("\n\n[^note]")[0],
  )
  assert.match(projectContent(parsed.content).html, /data-footnotes[\s\S]*<strong>number<\/strong>/)
  const invalid = source.replace("    Save the **number**.", "    {dynamic()}")
  await assert.rejects(page(invalid), {
    code: "DOCS_PROJECTION_MISSING",
    location: { source: file, section: "body", line: 19 },
  })
})

test("changelogs retain authored release order, dates, links and source lines across projections", async () => {
  const { compileMarkdown, inspectMdx, parseContentMdx } =
    await import("../packages/core/src/markdown.ts")
  const source = [
    "<Changelog>",
    '<Release version="v2" date="2024-02-29">',
    "",
    "Read the [upgrade steps](/upgrade).",
    "",
    "</Release>",
    "",
    '<Release version="v1" date="2023-03-01">First release.</Release>',
    "</Changelog>",
  ].join("\n")
  assert.ok(inspectMdx(source).every((item) => item.supported))
  const projected = compileMarkdown(source, "releases.mdx")
  assert.match(
    projected.html,
    /<strong>v2<\/strong> — <time datetime="2024-02-29">2024-02-29<\/time>/,
  )
  assert.match(
    projected.markdown,
    /v2[\s\S]*2024-02-29[\s\S]*\[upgrade steps\]\(\/upgrade\)[\s\S]*v1[\s\S]*First release/,
  )
  assert.deepEqual(
    projected.losses.map((loss) => loss.line),
    [1, 2, 8],
  )
  assert.deepEqual(parseContentMdx(source, { file: "releases.mdx" }).losses, projected.losses)
  for (const invalid of [
    source.replace("2024-02-29", "2023-02-29"),
    source.replace('version="v2"', "version={current}"),
    source.replace('version="v2"', 'version=""'),
    '<Release version="v1" date="2026-01-01" />',
  ]) {
    assert.ok(inspectMdx(invalid).some((item) => !item.supported))
    assert.throws(() => compileMarkdown(invalid, "releases.mdx"), {
      code: "DOCS_PROJECTION_MISSING",
    })
  }
})
