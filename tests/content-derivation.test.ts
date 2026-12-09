import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import test from "node:test"
import {
  analyzeDerivations,
  analyzeImpact,
  buildSemanticIndex,
  buildSourceIndex,
  checkContracts,
  createCompiler,
  createSemanticIndexBuilder,
  defineDimensions,
  type Context,
  type ContentDerivation,
  type Document,
} from "@docs-sdk-dev/core"
import { resolveDimensionData } from "@docs-sdk-dev/core/resources"
import { createSemanticReader, doc } from "@docs-sdk-dev/reader"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const compiler = createCompiler(async () => ({ text: "", revision: "file" }))
const page = (
  id: string,
  context: Context = {},
  derivedFrom?: ContentDerivation,
  text = id,
  scope = "guide",
) =>
  compiler.page({
    scope,
    id,
    title: id,
    dimensions: context,
    derivedFrom,
    file: [id, ...Object.values(context)].join("-") + ".md",
    text,
  })

const axes = defineDimensions({
  language: { role: "locale", values: ["en", "zh-CN"], default: "en", derivation: { from: "en" } },
  platform: { values: ["web", "mobile"], derivation: { from: "web" } },
})
const options = { editions: { axes } }
const report = (documents: Document[], selection = options) => {
  const result = buildSemanticIndex(documents, { digest, derivations: selection })
  return { ...analyzeDerivations(documents, result.index, selection), index: result.index }
}

test("an unqualified page can be the default source on arbitrary axes, with exact cross-dimension edges", async () => {
  const documents = await Promise.all([
    page("install"),
    page("install", { language: "zh-CN" }),
    page("install", { platform: "mobile" }),
    page("install", { language: "zh-CN", platform: "mobile" }),
  ])
  assert.deepEqual(report(documents, { editions: { axes: {} as typeof axes } }).rows, [])
  const { rows, diagnostics, index } = report(documents)
  assert.deepEqual(diagnostics, [])
  assert.deepEqual(
    rows.map((row) => [row.target.variantId, row.source.variantId]),
    [
      ["document:guide/install@language=zh-CN", "document:guide/install"],
      [
        "document:guide/install@language=zh-CN,platform=mobile",
        "document:guide/install@language=zh-CN",
      ],
      [
        "document:guide/install@language=zh-CN,platform=mobile",
        "document:guide/install@platform=mobile",
      ],
      ["document:guide/install@platform=mobile", "document:guide/install"],
    ],
  )
  const incremental = createSemanticIndexBuilder()
  const semanticOptions = { digest, derivations: options }
  assert.deepEqual(incremental.build(documents, semanticOptions).index, index)
  const changed = [await page("install", {}, undefined, "Edited base."), ...documents.slice(1)]
  assert.deepEqual(
    incremental.build(changed, semanticOptions),
    buildSemanticIndex(changed, semanticOptions),
  )
  const affected = await analyzeImpact({
    changes: [{ path: "install-zh-CN.md", change: "modified" }],
    sources: buildSourceIndex(index),
    semantic: createSemanticReader(index),
  })
  assert.deepEqual(affected.documents.map((item) => item.variant).sort(), [
    "document:guide/install@language=zh-CN",
    "document:guide/install@language=zh-CN,platform=mobile",
  ])
})

test("scoped strategies inherit, capture expected targets, and allow an edition to opt out or replace its sources", async () => {
  const documents = await Promise.all([
    page("install", {}, undefined, "base", "guide/advanced"),
    page("install", { language: "zh-CN" }, false, "independent", "guide/advanced"),
    page("global"),
    page(
      "article",
      { language: "zh-CN" },
      [doc("guide/global"), { document: "guide/advanced/install", context: { language: "zh-CN" } }],
      "article",
      "guide/advanced",
    ),
  ])
  const derivations = {
    dimensionDeclarations: [
      {
        owner: { kind: "scope" as const, scope: "guide" },
        definitions: { language: { ...axes.language, role: undefined } },
        source: "docs.config.ts",
      },
    ],
  }
  const { index, diagnostics } = buildSemanticIndex(documents, { digest, derivations })
  assert.deepEqual(diagnostics, [])
  const result = analyzeDerivations(documents, index, derivations)
  assert.deepEqual(
    result.rows.map((row) => [row.status, row.target.document, row.source.document]),
    [
      ["untracked", "document:guide/advanced/article", "document:guide/advanced/install"],
      ["untracked", "document:guide/advanced/article", "document:guide/global"],
      ["missing", "document:guide/global", "document:guide/global"],
    ],
  )
  assert.equal(
    analyzeDerivations(documents, index, {
      ...derivations,
      filter: { context: { language: "zh-CN" }, status: "missing" },
    }).rows.length,
    1,
  )
})

test("captured Extension facts participate in revision checks alongside generated document content", async () => {
  const documents = await Promise.all([
    page("upstream"),
    page("consumer", {}, [{ entity: "release:external/changelog" }, "guide/upstream"]),
  ])
  const fact = {
    id: "release:external/changelog",
    type: "release",
    data: { text: "Original record" },
    provenance: [{ source: "content/import.json" }],
  }
  const before = buildSemanticIndex(documents, { digest, entities: [fact] }).index
  const initial = analyzeDerivations(documents, before)
  const acknowledgements = {
    "document:guide/consumer": Object.fromEntries(
      initial.rows.map(({ source }) => [
        source.variantId,
        {
          variant: source.variantId,
          domain: source.domain,
          version: 1 as const,
          revision: source.revision!,
        },
      ]),
    ),
  }
  assert.deepEqual(analyzeDerivations(documents, before, { acknowledgements }).summary, {
    current: 2,
    stale: 0,
    untracked: 0,
    unverifiable: 0,
    missing: 0,
  })
  const after = buildSemanticIndex(documents, {
    digest,
    entities: [{ ...fact, data: { text: "Changed record" } }],
  }).index
  assert.deepEqual(
    analyzeDerivations(documents, after, { acknowledgements }).rows.map((row) => row.status),
    ["current", "stale"],
  )
  assert.equal(initial.rows[1]?.source.file, "content/import.json")
})

test("missing sources, ambiguous matches and exact edition cycles have located diagnostics", async () => {
  const documents = await Promise.all([
    page("first", {}, "guide/second"),
    page("second", {}, "guide/first"),
    page("missing", {}, "guide/nonexistent"),
    page("tied", { language: "en" }),
    page("tied", { platform: "web" }),
    page("ambiguous", { language: "en", platform: "web" }, "guide/tied"),
  ])
  const { diagnostics } = buildSemanticIndex(documents, { digest })
  assert.deepEqual(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.source]).sort(), [
    ["DOCS_DERIVATION_AMBIGUOUS", "ambiguous-en-web.md"],
    ["DOCS_DERIVATION_CYCLE", "second.md"],
    ["DOCS_DERIVATION_SOURCE_MISSING", "missing.md"],
  ])
})

test("compatible dimension policies skip impossible targets and report missing source variants", async () => {
  const documents = await Promise.all([
    page("guide"),
    page("guide", { platform: "mobile" }),
    page("example", { platform: "mobile" }),
  ])
  const derivations = {
    editions: {
      axes,
      compatibility: [{ when: { platform: "mobile" }, allow: { language: ["en"] } }],
    },
  }
  const { index, diagnostics } = buildSemanticIndex(documents, { digest, derivations })
  assert.deepEqual(diagnostics, [])
  const result = analyzeDerivations(documents, index, derivations)
  assert.deepEqual(
    result.rows
      .filter((row) => row.status === "missing")
      .map((row) => [row.missing, row.target.variantId, row.source.variantId]),
    [
      ["source", "document:guide/example@platform=mobile", "document:guide/example@platform=web"],
      ["target", "document:guide/guide@language=zh-CN", "document:guide/guide"],
    ],
  )
})

test("a field overlay reports each upstream text field without a verified entry", () => {
  const defaults = {
    title: "Install",
    labels: { run: "Run", stop: "Stop", empty: "" },
    steps: ["First"],
    count: 2,
  }
  const resolve = (...edits: { path: string[]; from?: unknown; value: unknown }[]) =>
    resolveDimensionData(
      [
        {
          context: { language: "zh-CN" },
          data: { $overlay: edits },
          source: "zh.json",
          revision: "1",
        },
      ],
      { language: "zh-CN" },
      defaults,
    )?.review
  assert.deepEqual(resolve(), {
    source: "zh.json",
    pending: [["title"], ["labels", "run"], ["labels", "stop"], ["steps"]],
  })
  assert.deepEqual(
    resolve(
      { path: ["title"], from: "Install", value: "安装" },
      { path: ["labels"], from: defaults.labels, value: { run: "运行", stop: "停止", empty: "" } },
      { path: ["steps"], value: ["第一步"] },
    )?.pending,
    [["steps"]],
    "a parent edit covers its fields, and an edit without from cannot be verified",
  )
  const parent = { path: ["labels"], from: defaults.labels, value: defaults.labels }
  const child = { path: ["labels", "run"], from: "Run", value: "运行" }
  assert.throws(() => resolve(parent, child), /Overlapping overlay field/)
  assert.throws(() => resolve(child, parent), /Overlapping overlay field/)
  assert.equal(
    resolveDimensionData([{ context: {}, data: defaults, source: "en.json", revision: "1" }], {})
      ?.review,
    undefined,
    "complete variants are reviewed as authored data",
  )
})

test("a generated edition's field overlay replaces its document acknowledgement", async () => {
  const english = await page("api")
  const translated = await page("api", { language: "zh-CN" })
  const locale = { editions: { axes: { language: axes.language } } }
  const report = (pending: string[][], acknowledged = false) => {
    const documents = [
      english,
      { ...translated, derivationOverlay: { source: "zh/api.data.json", pending } },
    ]
    const { index } = buildSemanticIndex(documents, { digest, derivations: locale })
    const acknowledgements = acknowledged
      ? {
          "document:guide/api@language=zh-CN": {
            "document:guide/api": {
              variant: "document:guide/api",
              domain: "content" as const,
              version: 1 as const,
              revision: "stale",
            },
          },
        }
      : undefined
    const result = analyzeDerivations(documents, index, { ...locale, acknowledgements })
    return { ...result, index }
  }
  const pending = report([["descriptions", "symbol:guide/run"]])
  assert.deepEqual(
    pending.rows.map((row) => [row.status, row.overlay, row.acknowledged]),
    [
      [
        "untracked",
        { source: "zh/api.data.json", pending: [["descriptions", "symbol:guide/run"]] },
        undefined,
      ],
    ],
  )
  const findings = checkContracts(pending.index, createSemanticReader(pending.index), {
    derivations: pending.rows,
  }).findings.filter(({ contract }) => contract === "derivation-current")
  assert.deepEqual(
    findings.map(({ entity, message }) => [entity, message]),
    [
      [
        "document:guide/api@language=zh-CN",
        '1 field of document:guide/api has no reviewed entry in zh/api.data.json: ["descriptions","symbol:guide/run"]. Add each field to $overlay with its from and value.',
      ],
    ],
  )
  assert.deepEqual(
    report([], true).rows.map((row) => [row.status, row.acknowledged]),
    [["current", undefined]],
    "a complete overlay is current, and a document acknowledgement does not apply",
  )
})
