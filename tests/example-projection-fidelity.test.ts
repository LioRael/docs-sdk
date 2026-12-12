import { readCollection } from "./fixtures/read-collection.ts"
import { inlineSource } from "@docs-sdk-dev/core/sources"
import test from "node:test"
import assert from "node:assert/strict"
import {
  componentRegistry,
  createCompiler,
  createProjectionCache,
  defineExample,
  type Artifact,
} from "@docs-sdk-dev/core"
import type { LiteralBlock } from "@docs-sdk-dev/reader/content-schema"

test("example fallback blocks retain native players, outline contributions, loss evidence and resolved links in every placement", async () => {
  const blocks: LiteralBlock[] = [
    {
      type: "heading",
      depth: 3,
      children: [{ type: "text", value: "Listen" }],
      outline: { kind: "demonstration", reference: "example:listen" },
    },
    {
      type: "media",
      kind: "audio",
      title: "Field recording",
      url: "/recording.ogg",
      transcript: { title: "Transcript", url: "/transcript/" },
    },
    {
      type: "paragraph",
      children: [
        { type: "link", url: "related.md", children: [{ type: "text", value: "Context" }] },
      ],
      losses: [
        {
          kind: "custom-block",
          target: "markdown",
          severity: "info",
          source: "catalog/meta.json",
          message: "Caption shortened.",
        },
      ],
    },
  ]
  const example = defineExample({
    id: "listen",
    source: "catalog/sample.tsx",
    projection: { semantic: () => blocks },
  })
  const components = componentRegistry([], [], "docs.config.ts", [example])
  const compiler = createCompiler(
    async (file) => ({
      revision: "r",
      text: file.endsWith(".mdx") ? '<Example ref="listen" />' : ":::example listen\n:::",
    }),
    undefined,
    (source, url) => {
      if (url !== "related.md") return url
      assert.equal(source, "catalog/sample.tsx")
      return "/related/"
    },
    { components, renderPlan: true },
  )
  const check = (artifact: Artifact) => {
    assert.match(artifact.html, /<audio controls[^>]*src="\/recording.ogg"/)
    assert.match(artifact.html, /<a href="\/related\/">Context<\/a>/)
    assert.match(artifact.markdown, /\[Field recording\]\(\/recording.ogg\)/)
    assert.ok(artifact.links?.some((link) => link.media && link.url === "/recording.ogg"))
    assert.ok(artifact.losses?.some((loss) => loss.kind === "media-player"))
    assert.ok(
      artifact.losses?.some(
        (loss) => loss.source === "catalog/meta.json" && loss.message === "Caption shortened.",
      ),
    )
    assert.deepEqual(artifact.outline, [
      { anchor: "listen", kind: "demonstration", reference: "example:listen" },
    ])
  }
  for (const file of ["guide/listen.md", "guide/listen.mdx"]) {
    const doc = await compiler.page({ file, title: "Sample", id: "sample", scope: "guide" })
    check(doc.sections[0]!.artifacts[0]!)
  }
  const collection = {
    id: "samples",
    scope: "guide",
    from: inlineSource(() => [{ id: "sample", title: "Sample", data: {} }]),
    template: {
      id: "sample",
      source: "templates/example.ts",
      sections: [{ id: "demo", build: () => example }],
    },
  }
  const [doc] = await compiler.collection(collection, await readCollection(collection), {
    definitionRevision: "d",
  })
  check(doc!.sections[0]!.artifacts[0]!)
})

test("combining registered example groups retains their shared group fallback and diagnoses conflicting defaults", () => {
  const grouped = (id: string, text: string) =>
    defineExample({
      id: "shape",
      projection: {
        semantic: () => [{ type: "paragraph", children: [{ type: "text", value: text }] }],
      },
      variants: [
        { when: { mode: id }, source: "catalog/" + id + ".tsx", markdown: "Variant " + id },
      ],
    })
  const a = grouped("a", "Common"),
    b = grouped("b", "Common")
  const combined = componentRegistry([], [], "config.ts", [a, b])
    .get("Example")!
    .exampleAssets!.get("shape")!
  assert.deepEqual(combined.fallbackBlocks, a.fallbackBlocks)
  assert.equal(combined.example.variants!.length, 2)
  assert.throws(() => componentRegistry([], [], "config.ts", [a, grouped("b", "Different")]), {
    code: "DOCS_EXAMPLE_AMBIGUOUS",
  })
})

test("recreated example groups keep shared variants and distinct group fallbacks", async () => {
  const cache = createProjectionCache()
  const makeCompiler = () => createCompiler(async () => ({ text: "", revision: "r" }), cache)
  const collection = {
    id: "samples",
    scope: "guide",
    from: inlineSource(() => [
      { id: "first", title: "First", data: { fallback: "First **fallback**." } },
      { id: "second", title: "Second", data: { fallback: "Second *fallback*." } },
    ]),
    template: {
      id: "sample",
      source: "templates/example.ts",
      sections: [
        {
          id: "demo",
          build: ({ data }: { data: { fallback: string } }) =>
            defineExample({
              id: "shared",
              markdown: data.fallback,
              variants: [
                {
                  source: "examples/solid.tsx",
                  when: { framework: "solid" },
                  markdown: "The **shared** variant.",
                },
              ],
            }),
        },
      ],
    },
  }
  const compile = async () =>
    makeCompiler().collection(collection, await readCollection(collection), {
      definitionRevision: "d",
    })
  const documents = await compile()
  const { hits, misses } = cache.stats()
  await compile()
  assert.equal(cache.stats().misses, misses)
  assert.ok(cache.stats().hits >= hits + 3)
  assert.deepEqual(
    documents.map((document) => {
      const example = document.sections[0]!.artifacts[0]!.example!
      return [example.groupFallbackHtml, example.variants![0]!.fallbackHtml]
    }),
    [
      ["<p>First <strong>fallback</strong>.</p>", "<p>The <strong>shared</strong> variant.</p>"],
      ["<p>Second <em>fallback</em>.</p>", "<p>The <strong>shared</strong> variant.</p>"],
    ],
  )
})
