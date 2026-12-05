import { readCollection } from "./fixtures/read-collection.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import {
  buildSemanticIndex,
  createCompiler,
  type EntityInput,
  type FileChange,
} from "@docs-sdk-dev/core"
import { type SourceRole } from "@docs-sdk-dev/reader"
import { analyzeImpact, buildSourceIndex, diffSemanticIndexes } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { componentReference } from "../packages/solid/src/component-reference.ts"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const read = async (path: string) => {
  const text = await readFile("apps/playground/" + path, "utf8")
  return { text, revision: digest(text) }
}
const data = {
  source: "site/disclosure.tsx",
  export: "Disclosure",
  example: "site/disclosure-example.tsx",
  summary: "Reveal content.",
  accessibility: "Keyboard operable.",
}
const collection = componentReference({
  id: "components",
  scope: "components",
  source: "docs.config.ts",
  templateConfig: "content/templates/components.json",
  entries: [
    { id: "disclosure", title: "Disclosure", dimensions: { version: "v1", locale: "en" }, data },
    {
      id: "disclosure",
      title: "Disclosure (fr)",
      dimensions: { version: "v1", locale: "fr" },
      data,
      sections: { props: { before: { file: "content/_notes/disclosure-fr.md" } } },
    },
    {
      id: "callout",
      title: "Callout",
      dimensions: { version: "v1", locale: "en" },
      data: {
        ...data,
        source: "site/card.tsx",
        export: "Callout",
        example: "site/examples/callout.tsx",
      },
    },
  ],
})
const documents = await createCompiler(read).collection(
  collection,
  await readCollection(collection, read),
  {
    definitionRevision: "d",
  },
)
const { index } = buildSemanticIndex(documents, { digest })
const sources = buildSourceIndex(index)
const roles: Record<string, SourceRole> = {
  "bun.lock": "toolchain",
  "docs.config.ts": "project",
  "site/style.css": "projection",
}
const analyze = (...changes: FileChange[]) =>
  analyzeImpact({ changes, sources, roles, semantic: createSemanticReader(index) })

test("the source index names each file's dependent variants", () => {
  assert.ok(
    sources.sources["site/disclosure.tsx"]!.variants.includes(
      "component:components/disclosure@version=v1",
    ),
  )
  assert.deepEqual(sources.sources["content/_notes/disclosure-fr.md"]!.variants, [
    "section:components/disclosure#props@locale=fr,version=v1",
  ])
  assert.ok(sources.sources["site/disclosure.tsx"]!.revisions.length === 1)
})

test("a component source change reaches every edition that documents it, and nothing else", async () => {
  const report = await analyze({ path: "site/disclosure.tsx", change: "modified" })
  assert.equal(report.coverage, "complete")
  assert.equal(report.recommendation, "rebuild-affected")
  assert.deepEqual(
    report.documents.map((document) => document.variant),
    [
      "document:components/disclosure@locale=en,version=v1",
      "document:components/disclosure@locale=fr,version=v1",
    ],
  )
  assert.deepEqual(
    report.documents[0]!.sections,
    ["accessibility", "overview", "props", "source", "usage"],
    "every section generated from the component or its symbol; examples come from another file",
  )
  assert.deepEqual(report.documents[0]!.causes, ["site/disclosure.tsx"])
  assert.deepEqual(Object.keys(report.entities), ["component", "prop", "symbol"])
  assert.ok(report.entities.prop!.every((id) => id.startsWith("prop:components/disclosure#")))
})

test("an edition-specific fragment affects only that edition", async () => {
  const report = await analyze({ path: "content/_notes/disclosure-fr.md", change: "modified" })
  assert.deepEqual(
    report.documents.map((document) => [document.variant, document.sections]),
    [["document:components/disclosure@locale=fr,version=v1", ["props"]]],
  )
  assert.deepEqual(report.entities, {})
})

test("shared configuration affects all bound pages; a removed dependency still names its dependants", async () => {
  const config = await analyze({ path: "content/templates/components.json", change: "modified" })
  assert.equal(config.documents.length, 3)
  const removed = await analyze({ path: "site/examples/callout.tsx", change: "removed" })
  assert.deepEqual(
    removed.documents.map((document) => [document.entity, document.sections]),
    [["document:components/callout", ["examples", "preview"]]],
  )
  assert.equal(removed.changes[0]!.attribution, "dependants")
})

test("impact carries new evidence through a cycle after a variant was already processed", async () => {
  const fact = (name: string, source: string): EntityInput => ({
    id: "symbol:" + name,
    type: "symbol",
    data: name,
    provenance: [{ source }],
  })
  const a = fact("a", "a.ts")
  const b = fact("b", "b.ts")
  const c = fact("c", "c.ts")
  const page = { id: "document:guide/start", type: "document", provenance: [] } as const
  const relations = [
    [a.id, b.id],
    [b.id, a.id],
    [b.id, c.id],
    [page.id, a.id],
  ] as const
  const { index } = buildSemanticIndex([], {
    digest,
    entities: [a, b, c, { ...page, data: {} }],
    relations: relations.map(([source, target]) => ({
      source,
      target,
      type: "derivedFrom",
      provenance: [],
    })),
  })
  const report = await analyzeImpact({
    sources: buildSourceIndex(index),
    changes: [
      { path: "a.ts", change: "modified" },
      { path: "c.ts", change: "modified" },
    ],
    semantic: createSemanticReader(index),
  })
  assert.deepEqual(report.entities.symbol, [a.id, b.id, c.id])
  assert.deepEqual(
    report.documents.map(({ causes }) => causes),
    [["a.ts", "c.ts"]],
  )
})

test("unattributable changes are conservative, unrelated files report no dependants", async () => {
  const none = await analyze(
    { path: "README.md", change: "modified" },
    { path: "notes/new.md", change: "added" },
  )
  assert.deepEqual(
    [none.coverage, none.recommendation, none.documents.length],
    ["complete", "none", 0],
  )
  assert.deepEqual(
    none.changes.map((change) => change.attribution),
    ["no-dependants", "no-dependants"],
  )
  for (const [path, attribution] of [
    ["content/helpers.ts", "unknown-effect"],
    ["docs.config.ts", "project"],
    ["bun.lock", "toolchain"],
  ] as const) {
    const report = await analyze({
      path,
      change: path === "content/helpers.ts" ? "added" : "modified",
    })
    assert.deepEqual(
      [report.coverage, report.recommendation, report.changes[0]!.attribution],
      ["conservative", "rebuild-all", attribution],
      path,
    )
  }
  const style = await analyze({ path: "site/style.css", change: "modified" })
  assert.deepEqual(
    [style.coverage, style.recommendation, style.documents.length],
    ["complete", "rebuild-affected", 0],
  )
})

test("the semantic diff reports only facts and sections whose content changed", async () => {
  const edited = new Map<string, string>()
  const readEdited = async (path: string) => {
    const text = edited.get(path) ?? (await readFile("apps/playground/" + path, "utf8"))
    return { text, revision: digest(text) }
  }
  const compile = async () => {
    const editedCollection = componentReference({
      id: "components",
      scope: "components",
      source: "docs.config.ts",
      entries: [
        {
          id: "disclosure",
          title: "Disclosure",
          dimensions: { version: "v1", locale: "en" },
          data,
        },
        {
          id: "disclosure",
          title: "Disclosure (fr)",
          dimensions: { version: "v1", locale: "fr" },
          data,
          sections: { props: { before: { file: "content/_notes/disclosure-fr.md" } } },
        },
      ],
    })
    const compiled = await createCompiler(readEdited).collection(
      editedCollection,
      await readCollection(editedCollection, readEdited),
      { definitionRevision: "d" },
    )
    return buildSemanticIndex(compiled, { digest }).index
  }
  const before = await compile()
  const source = await readFile("apps/playground/site/disclosure.tsx", "utf8")
  edited.set(
    "site/disclosure.tsx",
    source.replace(
      "Whether the disclosure starts expanded.",
      "Whether the disclosure is open at first.",
    ),
  )
  const diff = diffSemanticIndexes(before, await compile(), ["site/disclosure.tsx"])
  // The Source section quotes the file's revision, so any edit to the file genuinely changes it.
  const touched = [
    { id: "props", change: "modified" },
    { id: "source", change: "modified" },
  ]
  assert.deepEqual(
    diff.documents.map((document) => [document.variant, document.sections]),
    [
      ["document:components/disclosure@locale=en,version=v1", touched],
      ["document:components/disclosure@locale=fr,version=v1", touched],
    ],
    "a prop description changes the props tables, not the overview, usage or accessibility",
  )
  assert.deepEqual(diff.entities, {
    prop: [
      {
        variant: "prop:components/disclosure#defaultOpen@version=v1",
        change: "modified",
        causes: ["site/disclosure.tsx"],
      },
    ],
  })
  assert.equal(diff.navigation, false)
  assert.deepEqual(diff.documents[0]!.causes, ["site/disclosure.tsx"])

  edited.set(
    "site/disclosure.tsx",
    source.replace(
      "defaultOpen?: boolean",
      "defaultOpen?: boolean\n  /** Called on toggle. */\n  onToggle?: () => void",
    ),
  )
  const added = diffSemanticIndexes(before, await compile(), ["site/disclosure.tsx"])
  assert.deepEqual(added.entities.prop, [
    {
      variant: "prop:components/disclosure#onToggle@version=v1",
      change: "added",
      causes: ["site/disclosure.tsx"],
    },
  ])
})

test("a renamed or added document changes navigation", () => {
  const index = (title: string, extra = false) => ({
    schemaVersion: 1 as const,
    relations: [],
    entities: [
      {
        id: "document:guide/a",
        type: "document",
        variants: [
          {
            variantId: "document:guide/a",
            context: {},
            revision: "r",
            data: { title, route: "/guide/a/" },
            provenance: [{ source: "docs.config.ts" }],
          },
        ],
      },
      ...(extra
        ? [
            {
              id: "document:guide/b",
              type: "document",
              variants: [
                {
                  variantId: "document:guide/b",
                  context: {},
                  revision: "r",
                  data: { title: "B", route: "/guide/b/" },
                  provenance: [],
                },
              ],
            },
          ]
        : []),
    ],
  })
  assert.equal(diffSemanticIndexes(index("A"), index("A")).documents.length, 0)
  const renamed = diffSemanticIndexes(index("A"), index("Alpha"), ["docs.config.ts"])
  assert.deepEqual(
    [renamed.navigation, renamed.documents[0]!.change, renamed.documents[0]!.causes],
    [true, "modified", ["docs.config.ts"]],
  )
  const grown = diffSemanticIndexes(index("A"), index("A", true))
  assert.deepEqual(
    [grown.navigation, grown.documents.map((document) => [document.variant, document.change])],
    [true, [["document:guide/b", "added"]]],
  )
})

test("the Markdown impact report names pages, editions, sections, causes, facts and what was not checked", async () => {
  const { impactMarkdown } = await import("../packages/cli/src/impact.ts")
  const markdown = impactMarkdown({
    baseline: { snapshot: "s", buildRevision: "b", directory: "../base/dist/site" },
    current: "c",
    unchecked: ["site/style.css", "files the baseline build did not record as sources"],
    mode: "semantic",
    coverage: "complete",
    recommendation: "rebuild-affected",
    navigation: false,
    shardsRead: 3,
    changes: [{ path: "site/disclosure.tsx", change: "modified", attribution: "dependants" }],
    documents: [
      {
        entity: "document:components/disclosure",
        variant: "document:components/disclosure@locale=fr",
        context: { locale: "fr" },
        title: "Disclosure | FR",
        route: "/components/fr/disclosure/",
        change: "modified",
        sections: [
          { id: "props", change: "modified" },
          { id: "notes", change: "added" },
        ],
        causes: ["site/disclosure.tsx"],
      },
    ],
    entities: {
      prop: [{ variant: "prop:components/disclosure#open", change: "added", causes: [] }],
    },
  } as never)
  assert.match(markdown, /against `\.\.\/base\/dist\/site`/)
  assert.match(
    markdown,
    /\| Disclosure \\\| FR `\/components\/fr\/disclosure\/` \| locale=fr \| props, notes \(added\) \| `site\/disclosure\.tsx` \|/,
  )
  assert.match(markdown, /- prop: `prop:components\/disclosure#open` added/)
  assert.match(
    markdown,
    /Not checked: `site\/style\.css`, files the baseline build did not record as sources\./,
  )
})

test("semantic dependency impact reaches consumers of removed and added edges, with edition selection and cycles", () => {
  const document = (locale: string) => ({
    id: "document:guide",
    type: "document",
    context: { locale },
    data: { title: "Guide" },
    provenance: [],
    relations: [{ type: "requires" as const, target: "fragment:help" }],
  })
  const graph = (value: string, linked: boolean) =>
    buildSemanticIndex([], {
      digest,
      entities: [
        document("en"),
        document("fr"),
        {
          id: "fragment:help",
          type: "fragment",
          data: {},
          provenance: [],
          relations: [
            { type: "references", target: "fragment:help" },
            ...(linked ? [{ type: "derivedFrom" as const, target: "api:x" }] : []),
          ],
        },
        { id: "api:x", type: "api", context: { locale: "en" }, data: value, provenance: [] },
        { id: "api:x", type: "api", context: { locale: "fr" }, data: "unchanged", provenance: [] },
      ],
    }).index
  const before = graph("a", true),
    changed = graph("b", true),
    removed = graph("b", false)
  const diff = diffSemanticIndexes(before, changed)
  assert.deepEqual(diff.documents, [])
  assert.deepEqual(diff.dependants, [
    { document: "document:guide@locale=en", causes: ["api:x@locale=en"] },
  ])
  for (const [a, b] of [
    [changed, removed],
    [removed, changed],
  ] as const) {
    const relations = diffSemanticIndexes(a, b)
    assert.deepEqual(
      relations.dependants,
      ["en", "fr"].map((locale) => ({
        document: "document:guide@locale=" + locale,
        causes: [relations.relations[0]!.id],
      })),
    )
  }
})
