import { createPersistenceRuntime } from "@docs-sdk-dev/reader"
import test from "node:test"
import { createResourceResolver } from "@docs-sdk-dev/core/resources"
import assert from "node:assert/strict"
import {
  createDimensionRegistry,
  createDimensionRuntime,
  type DimensionDeclaration,
  type DimensionDefinitions,
} from "@docs-sdk-dev/reader"

const document = (scope: string, id: string, dimensions: Record<string, string> = {}) => ({
  identity: { scope, id, dimensions },
  route: "/" + [scope, id, ...Object.values(dimensions)].join("/") + "/",
})
const english = document("forms", "input", { locale: "en", version: "v1" })
const chinese = document("forms", "input", { locale: "zh", version: "v1" })
const englishOnly = document("forms", "label", { locale: "en", version: "v1" })
const sibling = document("cli", "install", { version: "v2" })
const plain = document("guide", "start")
const publication: {
  documents: ReturnType<typeof document>[]
  dimensionDeclarations: DimensionDeclaration[]
} = {
  documents: [english, chinese, englishOnly, sibling, plain],
  dimensionDeclarations: [
    {
      owner: { kind: "project" },
      source: "docs.config.ts",
      definitions: {
        locale: { values: ["en", "zh"], default: "en", fallback: "en", persistence: "local" },
      },
    },
    {
      owner: { kind: "scope", scope: "forms" },
      source: "docs.config.ts",
      definitions: { version: { values: ["v1", "v2"], default: "v1" } },
    },
    {
      owner: { kind: "scope", scope: "cli" },
      source: "docs.config.ts",
      definitions: { version: { values: ["v2"], default: "v2" } },
    },
    ...["en.md", "zh.md"].map((source) => ({
      owner: { kind: "document" as const, scope: "forms", id: "input" },
      source,
      definitions: {
        style: { kind: "preference" as const, values: ["compact", "full"], default: "full" },
      },
    })),
  ],
}

test("semantic owners inherit definitions, deduplicate edition sources and isolate sibling selections", () => {
  const runtime = createDimensionRuntime(publication)
  const { definitions, availability } = runtime.inspect(chinese.identity)
  assert.deepEqual(
    definitions.map((axis) => axis.id),
    ["project:locale", "document:forms/input:style", "scope:forms:version"],
  )
  assert.deepEqual(definitions[1]?.sources, ["en.md", "zh.md"])
  let updates = 0
  const stop = runtime.subscribe(() => updates++)
  runtime.select(english.identity, "style", "compact")
  runtime.select(english.identity, "locale", "zh")
  assert.equal(runtime.inspect(english.identity).resolved.style, "compact")
  assert.equal(runtime.inspect(chinese.identity).document, chinese)
  assert.deepEqual(runtime.inspect(englishOnly.identity).requested, { locale: "zh" })
  assert.deepEqual(runtime.inspect(sibling.identity).resolved, { version: "v2" })
  assert.deepEqual(
    availability.map((page) => page.route),
    [english.route, chinese.route],
  )
  assert.equal(runtime.inspect(plain.identity).status, "compatible")
  assert.equal(runtime.inspect(plain.identity).document, plain)
  stop()
  runtime.select(english.identity, "style", undefined)
  assert.equal(updates, 2)
})

test("fallback and explicit edition URLs preserve intent across navigation, subscription and storage restore", () => {
  const memory = new Map<string, string>()
  const options = () => ({
    persistence: createPersistenceRuntime({
      projectId: "docs",
      adapters: [
        {
          id: "local",
          read: (key) => memory.get(key),
          write(key, value) {
            memory.set(key, value)
          },
          remove(key) {
            memory.delete(key)
          },
        },
      ],
    }),
  })
  const runtime = createDimensionRuntime(publication, options())
  runtime.select(chinese.identity, "locale", "zh")
  assert.equal(JSON.parse([...memory.values()][0]!).value, "zh")
  const fallback = runtime.inspect(englishOnly.identity)
  assert.equal(fallback.status, "fallback")
  assert.deepEqual(fallback.reasons, [
    { key: "locale", reason: "fallback", requested: "zh", resolved: "en" },
  ])
  assert.equal(fallback.requested.locale, "zh")
  assert.equal(fallback.effective.locale, "zh")
  assert.equal(fallback.resolved.locale, "en")
  assert.deepEqual(
    runtime
      .choices(englishOnly.identity, "locale")
      .map(({ value, current, requested, available }) => [value, current, requested, available]),
    [
      ["en", true, false, true],
      ["zh", false, true, false],
    ],
  )
  const restored = createDimensionRuntime(publication, options())
  const direct = restored.inspect(english.identity, { edition: english.identity.dimensions })
  assert.equal(direct.document, english)
  assert.equal(direct.reasons[0]?.reason, "explicit-edition")
  assert.equal(restored.inspect(english.identity).document, chinese)
  const invalid = restored.inspect(english.identity, {
    edition: english.identity.dimensions,
    requested: { style: "obsolete" },
  })
  assert.equal(invalid.requested.style, "obsolete")
  assert.equal(invalid.effective.style, "full")
  assert.equal(invalid.resolved.style, "full")
  assert.ok(invalid.reasons.some((reason) => reason.key === "style" && reason.reason === "value"))
})

test("invalid shadowing, contradictory declarations and preferences in edition identities fail during registration", () => {
  const owner = { kind: "document" as const, scope: "forms", id: "input" }
  const invalid: DimensionDefinitions[] = [
    { locale: { values: ["en"] } },
    { style: { kind: "preference", values: ["wrong"] } },
  ]
  for (const definitions of invalid) {
    assert.throws(
      () =>
        createDimensionRegistry(publication.documents, [
          ...publication.dimensionDeclarations,
          { owner, source: "override.md", definitions },
        ]),
      { code: "DOCS_DIMENSION_CONFLICT" },
    )
  }
  assert.throws(
    () =>
      createDimensionRegistry(
        [document("forms", "input", { style: "full" })],
        publication.dimensionDeclarations,
      ),
    { code: "DOCS_DIMENSION_CONFLICT" },
  )
})

test("partial selectors and sparse availability produce explicit ambiguity and compatibility diagnostics", () => {
  const pages = [
    document("guide", "a", { locale: "zh" }),
    document("guide", "a", { version: "v2" }),
    document("guide", "a"),
  ]
  const runtime = createDimensionRuntime({
    documents: pages,
    dimensionPolicy: {
      axes: {},
      order: [],
      compatibility: [{ when: { locale: "zh" }, allow: { version: ["v2"] } }],
    },
  })
  const target = pages[0]!.identity
  const tie = runtime.inspect(target, { requested: { locale: "zh", version: "v2" } })
  assert.equal(tie.status, "ambiguous")
  assert.deepEqual(tie.candidates, [{ locale: "zh" }, { version: "v2" }])
  const incompatible = runtime.inspect(target, { requested: { locale: "zh", version: "v3" } })
  assert.equal(incompatible.status, "unavailable")
  assert.ok(incompatible.reasons.some((reason) => reason.reason === "compatibility"))
  assert.equal(runtime.inspect(target).document, pages[2])
})

test("a document preference selects a resource through the same policy and keeps its published edition", () => {
  const runtime = createDimensionRuntime({
    ...publication,
    dimensionPolicy: {
      order: [],
      axes: {},
      compatibility: [{ when: { locale: "zh" }, allow: { style: ["full"] } }],
    },
  })
  const policy = runtime.registry.policyFor(english.identity)
  assert.equal(policy, runtime.registry.policyFor(chinese.identity))
  assert.equal(policy.dimensions.style?.default, "full")
  const resources = createResourceResolver({
    id: "inputs",
    policy,
    steps: [],
    targets: [],
    sources: ["compact", "full"].map((style) => ({
      id: "snippet:input",
      source: style + ".ts",
      context: { style },
    })),
  })
  const before = runtime.inspect(english.identity)
  runtime.select(english.identity, "style", "compact")
  const after = runtime.inspect(english.identity)
  assert.equal(after.document, before.document)
  assert.deepEqual(after.availability, before.availability)
  const plan = resources.plan({ id: "snippet:input", context: after.resolved })
  assert.ok(plan.status === "authored" && plan.source.source === "compact.ts")
  const incompatible = { locale: "zh", style: "compact" }
  assert.equal(runtime.inspect(english.identity, { requested: incompatible }).status, "unavailable")
  assert.equal(
    resources.plan({ id: "snippet:input", context: incompatible }).status,
    "incompatible",
  )
})
