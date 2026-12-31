import { inlineSource } from "@docs-sdk-dev/core/sources"
import test from "node:test"
import assert from "node:assert/strict"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import {
  createCompiler,
  createManifest,
  DocsError,
  documentMarkdown,
  inlineCode,
  markdown,
} from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { createReader } from "@docs-sdk-dev/reader"
import { moveOrder, writeOrder } from "../packages/cli/src/move.ts"

const template = defineTemplate<{ enabled: boolean }>({
  id: "sample",
  source: "template.ts",
  sections: [
    { id: "a", title: "First", required: true, build: () => markdown("Body A") },
    {
      id: "b",
      title: "Second",
      build: ({ data }) => {
        assert.ok(data.enabled)
        return markdown("Body B")
      },
    },
    { id: "c", title: "Third", build: () => markdown("Body C") },
  ],
})
const read = async (path: string) => ({
  text:
    path === "bad.md"
      ? "## Duplicate title"
      : path.endsWith(".mdx")
        ? "<Unregistered />"
        : "Local text",
  revision: "r",
})
const compiler = createCompiler(read)
const collection = defineCollection({
  id: "test",
  scope: "test",
  template,
  templateConfig: "config.json",
  from: inlineSource<never>([]),
})
const options = { definitionRevision: "revision" }
const entry = { id: "example", title: "Example", data: { enabled: true } }

test("preserves the old append rule and applies explicit null, false and omit", async () => {
  const [doc] = await compiler.collection(
    collection,
    [
      {
        ...entry,
        data: { enabled: false },
        sections: {
          a: { before: null, replace: null, title: null },
          b: { replace: false, after: { file: "after.md" } },
          c: { omit: false },
        },
      },
    ],
    {
      ...options,
      config: {
        order: ["b"],
        sections: {
          a: { before: markdown("Inherited"), replace: markdown("Replaced"), title: "New" },
          c: { omit: true },
        },
      },
    },
  )
  assert.deepEqual(
    doc.sections.map((section) => section.id),
    ["b", "a", "c"],
  )
  assert.equal(doc.sections[1]!.title, "First")
  const text = documentMarkdown(doc)
  assert.match(text, /Local text[\s\S]*Body A[\s\S]*Body C/)
  assert.doesNotMatch(text, /Inherited|Replaced|Body B/)
})

test("entry order stands alone; replacement keeps identity and does not run template bodies", async () => {
  const [custom, replacement] = await compiler.collection(
    collection,
    [
      { ...entry, order: [], sections: { c: { omit: true } } },
      {
        id: "example",
        title: "Custom",
        dimensions: { locale: "fr" },
        replace: { file: "custom.md" },
      },
    ],
    { ...options, config: { order: ["c", "b", "a"] } },
  )
  assert.deepEqual(
    custom.sections.map((section) => section.id),
    ["a", "b"],
  )
  assert.deepEqual(
    custom.omitted.map((section) => section.id),
    ["c"],
  )
  assert.deepEqual(replacement.identity.dimensions, { locale: "fr" })
  assert.equal(replacement.mode, "replacement")
  assert.doesNotMatch(documentMarkdown(replacement), /Body A|Body B|Body C/)
})

test("rejects missing projection, heading conflicts and invalid required or order fields", async () => {
  for (const [config, code] of [
    [{ order: ["bogus"] }, "DOCS_SECTION_UNKNOWN"],
    [{ order: ["a", "a"] }, "DOCS_SECTION_DUPLICATE"],
    [{ order: null }, "DOCS_TEMPLATE_INVALID_CONFIG"],
    [{ sections: { a: { omit: true } } }, "DOCS_REQUIRED_SECTION_EMPTY"],
    [{ sections: { a: { before: { file: "bad.md" } } } }, "DOCS_FRAGMENT_HEADING"],
    [{ sections: { a: { replace: { file: "unprojected.mdx" } } } }, "DOCS_PROJECTION_MISSING"],
  ] as const) {
    await assert.rejects(
      compiler.collection(collection, [entry], { ...options, config }),
      (error: unknown) => error instanceof DocsError && error.code === code,
    )
  }
})

test("reader selects an exact edition and reads a single artifact on demand", async () => {
  const [doc] = await compiler.collection(
    collection,
    [{ ...entry, dimensions: { locale: "fr", version: "v1" } }],
    options,
  )
  const manifest = createManifest([doc], "build")
  const reads: string[] = []
  const reader = createReader(manifest, async (path) => {
    reads.push(path)
    return "Body A"
  })
  assert.equal(
    await reader.read(
      { scope: "test", id: entry.id, dimensions: { locale: "fr", version: "v2" } },
      "a",
    ),
    null,
  )
  const result = await reader.read(
    { scope: "test", id: entry.id, dimensions: { version: "v1", locale: "fr" } },
    "a",
  )
  assert.equal(result?.markdown, "Body A")
  assert.equal(reads.length, 1)
  assert.match(reads[0]!, /sections\/a\.md$/)
})

test("moves sections outside partial order and preserves unrelated configuration bytes", () => {
  const text = '{\r\n  "order": ["a"],\r\n  "sections": {"b":{"title":"order"}}\r\n}\r\n'
  assert.equal(
    writeOrder(text, moveOrder(["a", "b", "c"], ["a"], "c", "a", "config.json")),
    text.replace('["a"]', '["c", "a", "b"]'),
  )
  assert.equal(JSON.parse(writeOrder('{"sections":{}}', ["a", "b"])).order[1], "b")
})

test("a description flows to the manifest and the document entity, and must be non-empty", async () => {
  const { buildSemanticIndex } = await import("@docs-sdk-dev/core")
  const { createHash } = await import("node:crypto")
  const compile = createCompiler(async () => ({ text: "Body.", revision: "r" }))
  const doc = await compile.page({
    scope: "guide",
    id: "d",
    title: "D",
    description: "  Short summary.  ",
    file: "d.md",
  })
  assert.equal(doc.description, "Short summary.")
  assert.equal(createManifest([doc], "b").documents[0]!.description, "Short summary.")
  const { index } = buildSemanticIndex([doc], {
    digest: (text) => createHash("sha256").update(text).digest("hex"),
  })
  assert.equal(
    (
      index.entities.find((entity) => entity.id === "document:guide/d")!.variants[0]!.data as {
        description: string
      }
    ).description,
    "Short summary.",
  )
  await assert.rejects(
    compile.page({ scope: "guide", id: "e", title: "E", description: " ", file: "e.md" }),
    (error: unknown) => error instanceof DocsError && error.code === "DOCS_TEMPLATE_INVALID_CONFIG",
  )
})

test("inlineCode shows text with backticks exactly", async () => {
  assert.deepEqual(["size", "`${number}px`", "a``b", "`"].map(inlineCode), [
    "`size`",
    "`` `${number}px` ``",
    "```a``b```",
    "`` ` ``",
  ])
  // CommonMark gives back the text unchanged for each of them.
  const { compileMarkdown } = await import("../packages/core/src/markdown.ts")
  for (const text of ["`${number}px`", "a``b", "`"]) {
    const html = (await compileMarkdown(inlineCode(text), "t.md")).html
    assert.ok(html.includes(`<code>${text}</code>`), html)
  }
})

test("a code block's title becomes a figure caption on the web and stays in the Markdown", async () => {
  const { compileMarkdown, codeTitle } = await import("../packages/core/src/markdown.ts")
  assert.deepEqual(
    [
      'title="config.ts"',
      "title='a b.ts' {1,3}",
      "title=x.js",
      '{1} title=""',
      "showLineNumbers",
      undefined,
    ].map(codeTitle),
    ["config.ts", "a b.ts", "x.js", undefined, undefined, undefined],
  )
  const titled = await compileMarkdown('```ts title="a <b>.ts"\nexport {}\n```\n', "t.md")
  assert.equal(
    titled.html,
    '<figure><figcaption>a &#x3C;b>.ts</figcaption><pre><code class="language-ts">export {}\n</code></pre></figure>',
  )
  assert.match(titled.markdown, /^```ts title="a <b>\.ts"$/m)
  assert.equal(
    (await compileMarkdown("```sh\nbun i\n```\n", "t.md")).html,
    '<pre><code class="language-sh">bun i\n</code></pre>',
    "untitled blocks are unchanged",
  )
})

test("literal code groups use one compile and migration rule and preserve the code in Markdown", async () => {
  const { compileMarkdown, inspectMdx } = await import("../packages/core/src/markdown.ts")
  const group = (body: string) => "<CodeGroup>\n\n" + body + "\n\n</CodeGroup>"
  const code = (language: string, text: string) => "```" + language + "\n" + text + "\n```"
  const valid = group(code("sh", "echo one") + "\n\n" + code('sh title="Two"', "echo two"))
  assert.ok(inspectMdx(valid).every((item) => item.supported))
  const output = compileMarkdown(valid, "sample.mdx")
  assert.match(output.markdown, /echo one/)
  assert.match(output.markdown, /echo two/)
  assert.match(output.html, /data-docs-tabs="panels"/)
  assert.match(output.html, /<strong>Two<\/strong>/)
  assert.doesNotMatch(output.html, /<figcaption>/)
  assert.match(
    compileMarkdown(code('sh title="Two"', "echo two"), "standalone.md").html,
    /<figcaption>Two<\/figcaption>[\s\S]*echo two\n<\/code>/,
  )
  for (const body of [
    "plain prose",
    code("", "unlabelled"),
    code("sh", "a") + "\n\n" + code("sh", "b"),
  ]) {
    assert.ok(inspectMdx(group(body)).some((item) => !item.supported))
    assert.throws(() => compileMarkdown(group(body), "sample.mdx"))
  }
})

test("package installs project literal registry specs to all four managers", async () => {
  const { compileMarkdown, inspectMdx, parseContentMdx } =
    await import("../packages/core/src/markdown.ts")
  const source = '\n<PackageInstall packages="react@next  @scope/lib@1.2.3-beta.1" />'
  assert.equal(inspectMdx(source)[0]?.supported, true)
  const result = compileMarkdown(source, "install.mdx")
  assert.deepEqual(
    result.losses.map((loss) => [loss.source, loss.line]),
    [["install.mdx", 2]],
  )
  for (const command of ["npm install", "pnpm add", "yarn add", "bun add"])
    assert.ok(result.markdown.includes(command + " react@next @scope/lib@1.2.3-beta.1"))
  assert.match(result.html, /data-docs-tabs="panels" data-docs-package-install/)
  assert.match(result.html, /<strong>pnpm<\/strong>/)
  assert.doesNotMatch(result.html, /<figcaption>/)
  assert.deepEqual(parseContentMdx(source, { file: "install.mdx" }).losses, result.losses)
  for (const [attr, option] of [
    ["dev", " -D"],
    ["dev={true}", " -D"],
    ["dev={false}", ""],
    ["", ""],
  ]) {
    const input = '<PackageInstall packages="pkg@1 @scope/item" ' + attr + " />"
    assert.equal(inspectMdx(input)[0]?.supported, true)
    const { html, markdown } = compileMarkdown(input, "install.mdx")
    for (const prefix of ["npm install", "pnpm add", "yarn add", "bun add"]) {
      const expected = prefix + option + " pkg@1 @scope/item"
      assert.ok(html.includes(expected + "</code>"), html)
      assert.ok(markdown.includes(expected))
    }
  }
  for (const element of [
    'packages="pkg" dev={flag}',
    'packages="pkg" dev="yes"',
    'packages="pkg" dev dev',
    'packages="pkg" packages="extra"',
    'packages=""',
    'packages="--global"',
    'packages="pkg;other"',
    "packages={names}",
    'packages="pkg" extra="yes"',
  ]) {
    const invalid = "<PackageInstall " + element + " />"
    assert.equal(inspectMdx(invalid)[0]?.supported, false)
    assert.throws(() => compileMarkdown(invalid, "install.mdx"))
  }
  const nested = '<PackageInstall packages="pkg">\n\nKeep this text.\n\n</PackageInstall>'
  assert.equal(inspectMdx(nested)[0]?.supported, false)
  assert.throws(() => compileMarkdown(nested, "install.mdx"))
})
