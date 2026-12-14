import { inlineSource } from "@docs-sdk-dev/core/sources"
import test from "node:test"
import assert from "node:assert/strict"
import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
import {
  buildSearchIndex,
  createCompiler,
  evaluateRetrieval,
  indexSearchRecords,
  markdown,
  searchRecords,
} from "@docs-sdk-dev/core"
import { splitSearchIndex, createSearch, queryTerms, tokenize } from "@docs-sdk-dev/reader/search"

import { agentSearchRanking } from "../packages/cli/src/agent-search-ranking.ts"

const template = defineTemplate<{ body: string; props: string }>({
  id: "t",
  source: "t.ts",
  sections: [
    { id: "overview", build: ({ data }) => markdown(data.body, "notes.md") },
    { id: "props", title: "Props", build: ({ data }) => markdown(data.props, "src/widget.tsx") },
    {
      id: "installation",
      title: "Installation",
      build: () => markdown("Copy the file into your project."),
    },
  ],
})
const collection = defineCollection({
  id: "c",
  scope: "components",
  template,
  from: inlineSource<never>([]),
})
const documents = await createCompiler(async () => ({ text: "", revision: "r" })).collection(
  collection,
  [
    {
      id: "widget",
      title: "Widget",
      dimensions: { locale: "en" },
      data: {
        body: "A widget shows content.",
        props: "| `defaultOpen` | boolean | Whether it starts expanded. |",
      },
    },
    {
      id: "widget",
      title: "Gadget",
      dimensions: { locale: "fr" },
      data: {
        body: "Un gadget affiche du contenu.",
        props: "| `defaultOpen` | boolean | Ouvert au départ. |",
      },
    },
    {
      id: "panel",
      title: "Panel",
      data: { body: "Panels group content.", props: "| `title` | string | Heading. |" },
    },
  ],
  { definitionRevision: "d" },
)
const search = createSearch(buildSearchIndex(documents))

test("tokenize splits words in any script and camelCase identifiers", () => {
  assert.deepEqual(tokenize("defaultOpen starts, Propriétés! a 2 x1"), [
    "defaultopen",
    "default",
    "open",
    "starts",
    "propriétés",
    "x1",
  ])
})

test("index length includes each weighted occurrence and each camelCase part", () => {
  const index = indexSearchRecords([
    {
      ...searchRecords(documents)[0]!,
      title: "Open",
      heading: "defaultOpen",
      description: "Open by default",
      text: "defaultOpen open",
    },
  ])
  const entry = index.entries[0]!
  assert.deepEqual({ ...entry.terms }, { open: 10, defaultopen: 4, default: 6, by: 2 })
  assert.equal(entry.length, 22)
})

test("query filtering combines a document selector or condition with the requested edition", () => {
  const entries = buildSearchIndex(documents).entries.map((entry) => ({
    ...entry,
    when: { mode: "advanced" },
  }))
  const engine = createSearch({ schemaVersion: 1, entries })
  const context = { locale: "en" }
  assert.deepEqual(engine.query("defaultOpen", { context }).results, [])
  const advanced = engine.query("defaultOpen", { context: { ...context, mode: "advanced" } })
  assert.deepEqual(
    advanced.results.map((hit) => hit.document),
    ["document:components/widget@locale=en"],
  )
  assert.deepEqual(engine.query("defaultOpen", { context, acceptDocument: () => true }), advanced)
})

test("results are ranked, edition-filtered and carry IDs, routes and sources", () => {
  const english = search.query("widget props", { context: { locale: "en" } })
  assert.equal(english.results[0]!.section, "section:components/widget#props@locale=en")
  assert.equal(english.results[0]!.document, "document:components/widget@locale=en")
  assert.equal(english.results[0]!.route, "/components/locale/en/widget/#props")
  assert.deepEqual(
    english.results[0]!.sources,
    ["src/widget.tsx", "t.ts"],
    "content source and the template that assembled it",
  )
  assert.ok(
    english.results.every((result) => result.context.locale !== "fr"),
    "a French edition never answers an English question",
  )
  const french = search.query("gadget", { context: { locale: "fr" } })
  assert.ok(
    french.results.length > 0 && french.results.every((result) => result.context.locale === "fr"),
  )
  assert.ok(
    search
      .query("panels")
      .results.some((result) => result.section === "section:components/panel#overview"),
    "pages without editions match any context",
  )
  assert.deepEqual(
    search
      .query("open")
      .results.map((result) => result.section)
      .slice(0, 2)
      .sort(),
    ["section:components/widget#props@locale=en", "section:components/widget#props@locale=fr"],
    "camelCase parts are searchable",
  )
  assert.deepEqual(search.query("zzz nothing").results, [])
})

test("a query leaves out its language's function words, and keeps them when nothing else is left", () => {
  assert.deepEqual(
    queryTerms("How do I make the widget start expanded?"),
    ["make", "widget", "start", "expanded"],
    "English without a locale",
  )
  assert.deepEqual(
    queryTerms("Quelles propriétés accepte la divulgation ?", "fr-CA"),
    ["propriétés", "accepte", "divulgation"],
    "a regional locale uses its language",
  )
  assert.deepEqual(queryTerms("comment marche le thème", "fr"), ["marche", "thème"])
  assert.deepEqual(
    queryTerms("comment syntax"),
    ["comment", "syntax"],
    "French function words do not apply to an English query",
  )
  assert.deepEqual(
    queryTerms("Wie öffnet man das Widget?", "de"),
    ["wie", "öffnet", "man", "das", "widget"],
    "no built-in list: every word counts",
  )
  assert.deepEqual(
    queryTerms("no component has this ID"),
    ["no", "component", "has", "id"],
    "negation and possession carry meaning",
  )
  assert.deepEqual(queryTerms("how to"), ["how", "to"], "a query of only function words keeps them")
  assert.deepEqual(search.query("How do I make the widget start expanded?").terms, [
    "make",
    "widget",
    "start",
    "expanded",
  ])
})

test("pages full of question words do not outrank the section that answers", async () => {
  const faq = await createCompiler(async () => ({ text: "", revision: "r" })).collection(
    collection,
    [
      {
        id: "faq",
        title: "FAQ",
        data: {
          body: "How do I do this? How is the thing done? How do you do it? What is it?",
          props: "",
        },
      },
    ],
    { definitionRevision: "d" },
  )
  const mixed = createSearch(buildSearchIndex([...documents, ...faq]))
  assert.equal(
    mixed.query("How do I install the widget?", { context: { locale: "en" }, limit: 1 }).results[0]!
      .section,
    "section:components/widget#installation@locale=en",
  )
})

test("a query word counts once per section, at its best match, however many longer words it prefixes", async () => {
  const pages = await createCompiler(async () => ({ text: "", revision: "r" })).collection(
    collection,
    [
      {
        id: "many",
        title: "Many",
        data: { body: "The reader reads readable readouts with readers and readings.", props: "" },
      },
      { id: "one", title: "One", data: { body: "Read the file once.", props: "" } },
    ],
    { definitionRevision: "d" },
  )
  const prefixes = createSearch(buildSearchIndex(pages))
  assert.equal(
    prefixes.query("read", { limit: 1 }).results[0]!.section,
    "section:components/one#overview",
    "the exact word outranks a pile of words that only start with it",
  )
})

test("prefixes stand in for stems without assuming a language", () => {
  const top = search.query("install", { limit: 1 }).results[0]!
  assert.match(top.section, /#installation(@|$)/, "install finds the Installation section")
})

test("the retrieval eval reports recall, MRR and citations, and fails below the minimum", () => {
  const passing = evaluateRetrieval(
    {
      schemaVersion: 1,
      k: 2,
      questions: [
        {
          id: "props",
          question: "widget props",
          context: { locale: "en" },
          expect: { section: "section:components/widget#props", source: "src/widget.tsx" },
        },
        {
          id: "panel",
          question: "panels group",
          expect: { section: "section:components/panel#overview" },
        },
      ],
    },
    search,
  )
  assert.deepEqual(
    [passing.status, passing.recall, passing.mrr, passing.citations],
    ["pass", 1, 1, { checked: 1, correct: 1 }],
  )
  const failing = evaluateRetrieval(
    {
      schemaVersion: 1,
      k: 1,
      minimumRecall: 1,
      questions: [
        {
          id: "miss",
          question: "unrelated words",
          expect: { section: "section:components/panel#props" },
        },
        {
          id: "wrong-source",
          question: "widget props",
          context: { locale: "en" },
          expect: { section: "section:components/widget#props", source: "other.ts" },
        },
      ],
    },
    search,
  )
  assert.equal(failing.status, "fail")
  assert.deepEqual(
    failing.questions.map((question) => [question.id, question.hit, question.cited]),
    [
      ["miss", false, undefined],
      ["wrong-source", true, false],
    ],
  )
  assert.equal(
    evaluateRetrieval(
      {
        schemaVersion: 1,
        minimumRecall: 0.5,
        questions: [
          {
            id: "hit",
            question: "panels",
            expect: { section: "section:components/panel#overview" },
          },
          {
            id: "miss",
            question: "unrelated",
            expect: { section: "section:components/panel#props" },
          },
        ],
      },
      search,
    ).status,
    "pass",
    "minimumRecall is the gate",
  )
})

test("a page description guides page-level questions to the page's first section only", async () => {
  const withDescription = await createCompiler(async () => ({
    text: "",
    revision: "r",
  })).collection(
    collection,
    [
      {
        id: "gauge",
        title: "Gauge",
        description: "Shows telemetry readings at a glance.",
        data: { body: "A gauge.", props: "| `value` | number | Current. |" },
      },
    ],
    { definitionRevision: "d" },
  )
  const results = createSearch(buildSearchIndex(withDescription)).query(
    "telemetry readings",
  ).results
  assert.deepEqual(
    results.map((result) => result.section),
    ["section:components/gauge#overview"],
  )
})

test("a result points at the subheading that shares the query's words, keeping the section's rank", async () => {
  const guide = await createCompiler(async () => ({
    text: "Intro.\n\n## Install with bun\n\nRun bun add.\n\n## Configure the theme\n\nSet colors.",
    revision: "r",
  })).page({ id: "setup", scope: "guide", title: "Setup", file: "content/setup.md" })
  const index = buildSearchIndex([guide])
  assert.deepEqual(index.entries[0]!.subheadings, [
    { anchor: "install-with-bun", text: "Install with bun" },
    { anchor: "configure-the-theme", text: "Configure the theme" },
  ])
  const engine = createSearch(index)
  const [theme] = engine.query("theme colors").results
  assert.deepEqual(
    [theme!.section, theme!.route, theme!.subheading],
    ["section:guide/setup#body", "/guide/setup/#configure-the-theme", "Configure the theme"],
  )
  assert.equal(
    engine.query("config").results[0]!.route,
    "/guide/setup/#configure-the-theme",
    "prefix matches count",
  )
  const [intro] = engine.query("intro").results
  assert.deepEqual(
    [intro!.route, intro!.subheading],
    ["/guide/setup/#body", undefined],
    "no shared words: the section itself",
  )
  assert.ok(!("subheadings" in intro!), "results do not carry the whole heading list")
})

test("a locale's index answers that locale's searches exactly as the full index does", () => {
  const full = buildSearchIndex(documents)
  const split = splitSearchIndex(full)
  assert.deepEqual([...split.keys()], ["en", "fr"])
  assert.ok(split.get("fr")!.entries.every((entry) => entry.context.locale !== "en"))
  for (const locale of ["en", "fr"])
    for (const query of ["widget props", "panel", "contenu", "default open", "copy"])
      assert.deepEqual(
        createSearch(split.get(locale)!).query(query, { context: { locale }, limit: 10 }),
        search.query(query, { context: { locale }, limit: 10 }),
        `${locale}: ${query}`,
      )
  assert.equal(
    splitSearchIndex({
      schemaVersion: 1,
      entries: full.entries.filter((entry) => entry.context.locale !== "fr"),
    }).size,
    0,
    "one locale: no split",
  )
})

test("CJK queries find the same localized heading through Agent ranking and deployed Site shards", async () => {
  const { createStaticSearchClient } = await import("@zbsearch/static")
  const { searchFields } = await import("@docs-sdk-dev/web/search-contract")
  const { searchFiles } = await import("@docs-sdk-dev/site/adapter")
  const { closestSubheading } = await import("@docs-sdk-dev/reader/search")
  for (const [locale, title, question] of [
    ["zh-TW", "管理用戶權限", "權限"],
    ["ja", "利用者の権限を設定する", "権限"],
    ["ko", "사용자 권한 설정", "권한"],
  ] as const) {
    const compiler = createCompiler(async () => ({ text: "", revision: "r" }))
    const pages = await compiler.collection(
      collection,
      [
        {
          id: "access",
          title: "Admin",
          dimensions: { locale },
          data: { body: "## " + title, props: "" },
        },
        {
          id: "other",
          title: "Other",
          dimensions: { locale },
          data: { body: "其他説明", props: "" },
        },
      ],
      { definitionRevision: "r" },
    )
    const records = searchRecords(pages)
    const agent = createSearch(buildSearchIndex(pages)).query(question, { context: { locale } })
      .results[0]!
    assert.equal(agent.subheading, title)
    const files = await searchFiles(records)
    const client = createStaticSearchClient({
      baseUrl: "/",
      fetchBytes: async (path) => files.get(path)!,
    })
    const hits = await client.search<(typeof records)[number]>({
      term: queryTerms(question, locale).join(" "),
      properties: [...searchFields],
    })
    const first = hits.hits[0]!.document
    assert.equal(first.route.split("#")[0], agent.route.split("#")[0])
    assert.equal(closestSubheading(first.subheadings, question, locale)?.text, title)
  }
})

test("the reader can still match a whole CJK term in an older published index", () => {
  const entry = buildSearchIndex(documents).entries[0]!
  const engine = createSearch({
    schemaVersion: 1,
    entries: [{ ...entry, terms: { 管理用戶權限: 1 }, length: 1 }],
  })
  assert.equal(engine.query("管理用戶權限").results[0]?.section, entry.section)
})

test("site records and agent ranking share one block-code policy while inline names remain searchable", async () => {
  const docs = await createCompiler(async () => ({ text: "", revision: "r" })).collection(
    collection,
    [
      {
        id: "manual",
        title: "Manual",
        data: {
          props: "",
          body: [
            "Call `inlineMethod`.",
            "",
            "> ~~~~ts",
            "> nestedExample()",
            "> ~~~~",
            "",
            "    indentedExample()",
            "",
            "![Visitor legend](/internalAssetName.svg)",
            "",
            "````text",
            "```",
            "literalExample()",
            "```",
            "````",
          ].join("\n"),
        },
      },
    ],
    { definitionRevision: "d" },
  )
  for (const policy of ["include", "exclude"] as const) {
    const record = searchRecords(docs, policy)[0]!
    const terms = buildSearchIndex(docs, policy).entries[0]!.terms
    for (const word of ["nestedExample", "indentedExample", "literalExample"]) {
      assert.equal(record.text.includes(word), policy === "include")
      assert.equal(Object.hasOwn(terms, word.toLowerCase()), policy === "include")
    }
    assert.ok(record.text.includes("inlineMethod") && terms.inlinemethod)
    assert.ok(record.text.includes("Visitor legend") && !record.text.includes("internalAssetName"))
  }
})

test("warm search extraction reuses exact bodies while metadata, policy and membership stay current", async () => {
  const { createSearchRecordBuilder } = await import("@docs-sdk-dev/core")
  const builder = createSearchRecordBuilder()
  const edited = structuredClone(documents)
  const record = edited[0]!
  record.title = "Changed heading"
  record.route = "/published/alternative/"
  const artifact = record.sections[0]!.artifacts[0]!
  artifact.markdown += "\n\n```ts\nneedle();\n```"
  assert.deepEqual(builder.records(documents), searchRecords(documents))
  const cold = builder.stats()
  assert.deepEqual(builder.records(edited), searchRecords(edited))
  assert.equal(builder.stats().parsed - cold.parsed, 1)
  const included = builder.records(edited, "include")
  assert.deepEqual(included, searchRecords(edited, "include"))
  assert.ok(included.some((entry) => entry.text.includes("needle()")))
  assert.deepEqual(builder.records([]), [])
  const empty = builder.stats()
  builder.records(documents)
  assert.equal(builder.stats().parsed - empty.parsed, cold.parsed)
})

test("constructor remains a numeric search term after full and sharded publication", () => {
  const record = (id: string, text: string, locale: string) => ({
    section: "section:api/" + id,
    document: "document:api/" + id,
    route: "/api/" + id,
    title: id,
    context: { locale },
    sources: [],
    snippet: text,
    text,
  })
  const index = indexSearchRecords([
    record("create", "Constructor constructor", "en"),
    record("read", "widget", "en"),
    record("ouvrir", "Ouvrir", "fr"),
  ])
  assert.equal(index.entries[0]!.terms["constructor"], 2)
  assert.ok(index.entries.every((entry) => Number.isFinite(entry.length)))
  for (const artifact of [index, splitSearchIndex(index).get("en")!]) {
    const reader = createSearch(JSON.parse(JSON.stringify(artifact)))
    assert.deepEqual(
      reader.query("constructor").results.map((hit) => hit.document),
      ["document:api/create"],
    )
    const hits = reader.query("constructor widget").results
    assert.deepEqual(hits.map((hit) => hit.document).sort(), [
      "document:api/create",
      "document:api/read",
    ])
    assert.ok(hits.every((hit) => Number.isFinite(hit.score)))
  }
})

test("a subset keeps the collection vocabulary when matching subheadings", () => {
  const entry = buildSearchIndex(documents).entries[0]!
  const engine = createSearch({
    schemaVersion: 1,
    entries: [
      {
        ...entry,
        terms: { constructor: 2 },
        length: 2,
        subheadings: [{ anchor: "config", text: "Configuration" }],
      },
    ],
    collection: {
      entries: 2,
      averageLength: 2,
      frequency: { constructor: 1, configuration: 1 },
    },
  })
  const [result] = engine.query("constructor config").results
  assert.equal(result?.subheading, "Configuration")
  assert.equal(result?.score, 0.9531)
})

test("cached assemblies reuse the parser's search text only for the exact unmodified section", async () => {
  const { cloneCompiledDocument, createSearchRecordBuilder } = await import("@docs-sdk-dev/core")
  for (const text of [
    "A plain  paragraph\ncontinued on the next line.\n",
    "## Options\n\n![A diagram](icon.png) and `inlineValue`.\n\n```ts\nblockIdentifier()\n```",
  ]) {
    const compiler = createCompiler(async () => ({ revision: "test", text }))
    const original = await compiler.page({
      scope: "guide",
      id: "test",
      title: "Test",
      file: "input.md",
    })
    const copy = cloneCompiledDocument(original)
    const builder = createSearchRecordBuilder()
    for (const policy of ["include", "exclude"] as const) {
      const expected = searchRecords([structuredClone(copy)], policy)
      assert.deepEqual(builder.records([copy], policy), expected)
    }
    assert.deepEqual(builder.stats(), { reused: 2, parsed: 0 })
    copy.sections[0]!.artifacts[0]!.markdown += "\n\nChanged words."
    assert.match(builder.records([copy])[0]!.text, /Changed words/)
    assert.doesNotMatch(builder.records([original])[0]!.text, /Changed words/)
    assert.equal(builder.stats().parsed, 1)
  }
})

test("result highlighting marks query words as ranking matches them", async () => {
  const { matchedRanges } = await import("@docs-sdk-dev/reader/search")
  const marked = (text: string, query: string, locale?: string) =>
    matchedRanges(text, query, locale).map(([start, end]) => text.slice(start, end))
  // Function words do not count, unless the query has nothing else.
  assert.deepEqual(marked("How the cache works", "how does the cache work"), ["cache", "work"])
  assert.deepEqual(marked("How to do it", "how to"), ["How", "to"])
  // camelCase parts match on their own; adjacent matches join into one mark.
  assert.deepEqual(marked("Set defaultOpen to start expanded", "open"), ["Open"])
  assert.deepEqual(marked("Set defaultOpen", "default open"), ["defaultOpen"])
  assert.deepEqual(marked("🎛 openV2ÉtéCache", "V2 cache"), ["V2", "Cache"])
  // Words of four or more letters mark the start of longer words; shorter ones match whole words only.
  assert.deepEqual(marked("Validation and validity", "valid"), ["Valid", "valid"])
  assert.deepEqual(marked("Caching and cat", "cat"), ["cat"])
  assert.deepEqual(marked("Comment installer le paquet", "comment installer", "fr"), ["installer"])
  assert.deepEqual(marked("管理用戶權限", "權限", "zh-TW"), ["權限"])
  assert.deepEqual(marked("<b>tags</b> & more", "tags"), ["tags"])
  assert.deepEqual(matchedRanges("Anything", "  "), [])
})

test("offline answer assertions distinguish grounded citations and missing answer text", async () => {
  const { evaluateAnswers } = await import("@docs-sdk-dev/core")
  const dataset = {
    schemaVersion: 1 as const,
    questions: [
      {
        id: "setup",
        question: "How?",
        expect: {
          section: "section:tools/guide#body",
          answer: { contains: ["docs build"], citations: ["tools/guide#body"] },
        },
      },
    ],
  }
  assert.equal(evaluateAnswers(dataset).passed, 0)
  const submission = {
    producer: "fixture",
    version: "1",
    answers: { setup: { text: "Run docs build.", citations: [] as string[] } },
  }
  assert.deepEqual(evaluateAnswers(dataset, submission).results[0]!.missingCitations, [
    "tools/guide#body",
  ])
  submission.answers.setup.citations.push("tools/guide#body")
  assert.equal(evaluateAnswers(dataset, submission).passed, 1)
})

test("explicit file references prefer whole paths without changing default search or edition filters", () => {
  const base = buildSearchIndex(documents).entries[0]!
  function entry(id: string, snippet: string, context = { locale: "en" }) {
    return {
      ...base,
      section: id,
      document: id,
      route: "/" + id,
      context,
      snippet,
      terms: { read: 1, content: 1, value: 1, json: 1, next: 1, js: 1 },
    }
  }
  const index = {
    schemaVersion: 1 as const,
    entries: [
      entry("a-unrelated", "See cache/value.json and content/value.json.backup."),
      entry("b-exact", "Read ./content/value.json."),
      entry("c-other-edition", "Read content/value.json.", { locale: "zh-CN" }),
    ],
  }
  const engine = createSearch(index)
  const agent = createSearch(index, agentSearchRanking)
  const context = { locale: "en" }
  const query = "Read content/value.json."
  assert.equal(engine.query(query, { context }).results[0]?.document, "a-unrelated")
  assert.deepEqual(
    agent.query(query, { context }).results.map((hit) => hit.document),
    ["b-exact", "a-unrelated"],
  )
  assert.equal(
    agent.query("Read Next.js", { context }).results[0]?.score,
    engine.query("Read Next.js", { context }).results[0]?.score,
  )
})

test("context intent distinguishes procedures, exact error codes and natural failure reports", () => {
  const base = buildSearchIndex(documents).entries[0]!
  const all = {
    pin: 1,
    how: 1,
    fix: 1,
    doc: 1,
    docs: 1,
    remote: 1,
    mismatch: 1,
    revision: 1,
    固定: 1,
    摘要: 1,
  }
  const make = (id: string, heading?: string, terms = all, locale = "en") => ({
    ...base,
    document: id,
    section: id,
    heading,
    context: { locale },
    terms,
  })
  const entries = [
    make("a-mismatch", "DOCS_REMOTE_PIN_MISMATCH", { ...all, pin: 3, mismatch: 5 }),
    make("b-pin", "DOCS_REMOTE_PIN", { ...all, pin: 3, mismatch: 2 }),
    make("c-guide"),
    make("z-diagnostic", "DOCS_REMOTE_PIN", { ...all, 摘要: 4 }, "zh-CN"),
    make("z-guide", undefined, all, "zh-CN"),
  ]
  const index = { schemaVersion: 1 as const, entries }
  const engine = createSearch(index)
  const agent = createSearch(index, agentSearchRanking)
  const first = (q: string, locale = "en", useAgent = true) =>
    (useAgent ? agent : engine).query(q, { context: { locale } }).results[0]?.document
  assert.equal(first("How do I pin a revision?"), "c-guide")
  assert.equal(first("How do I pin a revision?", "en", false), "a-mismatch")
  assert.equal(first("How do I fix a mismatch?"), "a-mismatch")
  assert.equal(first("How do I fix docs_remote_pin?"), "b-pin")
  assert.equal(first("远程固定的摘要不是有效值，怎么修？", "zh-CN"), "z-diagnostic")
})
