import { factContext } from "@docs-sdk-dev/reader"
import assert from "node:assert/strict"
import test from "node:test"
import { all, any, defineDimensions, match, not, type DimensionSelection } from "@docs-sdk-dev/core"
import { dimensionContext } from "@docs-sdk-dev/core"
import {
  createDimensionInspector,
  createDimensionRegistry,
  createDimensionRuntime,
  createPersistenceRuntime,
  matchesCondition,
  type DimensionDeclaration,
  type DimensionDefinitions,
  type Condition,
} from "@docs-sdk-dev/reader"
import { createContextBridge, createRequestContextSnapshot } from "@docs-sdk-dev/web/context-bridge"

const axes = defineDimensions({
  product: { kind: "preference", values: ["framework", "sdk", "site"], default: "framework" },
  framework: {
    kind: "preference",
    values: ["solid", "react", "next"],
    when: { product: "framework" },
    persistence: "local",
  },
  rendering: {
    kind: "preference",
    values: ["ssg", { id: "ssr", when: { framework: ["solid", "react"] } }],
    when: any(
      match({ product: "site" }),
      all({ product: "framework" }, not({ framework: "next" })),
    ),
    default: "ssg",
    defaults: [{ value: "ssr", when: { framework: "react" } }],
  },
})
const declarations: DimensionDeclaration[] = [
  { owner: { kind: "project" }, definitions: axes, source: "docs.config.ts" },
  {
    owner: { kind: "document", scope: "guide", id: "intro" },
    source: "intro.mdx",
    definitions: {
      language: {
        kind: "preference",
        when: { product: "framework" },
        values: [{ id: "tsx", when: { rendering: "ssr" } }],
      },
      disclosure: {
        kind: "preference",
        values: ["inline", "expanded"],
        default: "inline",
        defaults: [{ value: "expanded", when: { language: "tsx" } }],
      },
    },
  },
]
const intro = { identity: { scope: "guide", id: "intro", dimensions: {} }, route: "/guide/intro/" }
const sibling = {
  identity: { scope: "guide", id: "sibling", dimensions: {} },
  route: "/guide/sibling/",
}
const publication = { documents: [intro, sibling], dimensionDeclarations: declarations }

test("conditions preserve literal IDs, serialize, and match absence explicitly", () => {
  const condition: Condition<DimensionSelection<typeof axes>> = any(
    { product: ["framework", "sdk"], rendering: "ssr" },
    all({ framework: null }, not({ product: "site" })),
  )
  // @ts-expect-error Only declared IDs are accepted in typed conditions.
  const invalid: Condition<DimensionSelection<typeof axes>> = { rendering: "invalid" }
  assert.equal(matchesCondition(invalid, {}), false)
  assert.equal(matchesCondition(JSON.parse(JSON.stringify(condition)), { product: "sdk" }), true)
  assert.equal(matchesCondition(condition, { product: "framework", framework: "react" }), false)
  assert.equal(
    matchesCondition(condition, { product: "framework", framework: "react", rendering: "ssr" }),
    true,
  )
})

test("dependency order projects only active and available values, with deterministic defaults", () => {
  const { inspect } = createDimensionInspector(
    JSON.parse(JSON.stringify(publication)) as typeof publication,
  )
  const initial = inspect(intro.identity)
  assert.deepEqual(initial.effective, {
    product: "framework",
    framework: "solid",
    rendering: "ssg",
    disclosure: "inline",
  })
  assert.deepEqual(initial.available.language, [])
  assert.ok(initial.active.some(({ name }) => name === "language"))
  const react = inspect(intro.identity, { requested: { framework: "react" } })
  assert.equal(react.resolved.rendering, "ssr")
  assert.equal(react.resolved.language, "tsx")
  assert.equal(react.resolved.disclosure, "expanded")
  assert.equal(
    inspect(sibling.identity, { requested: { framework: "react" } }).resolved.language,
    undefined,
  )
  const sdk = inspect(intro.identity, {
    requested: { product: "sdk", framework: "react", rendering: "ssr" },
  })
  assert.deepEqual(sdk.effective, { product: "sdk", disclosure: "inline" })
  assert.equal(sdk.available.framework, undefined)
  const site = inspect(intro.identity, { requested: { product: "site", rendering: "ssr" } })
  assert.equal(site.resolved.rendering, "ssg")
  assert.ok(site.reasons.some(({ reason }) => reason === "conditional-value"))
  assert.equal(
    inspect(intro.identity, {
      requested: { framework: "react", rendering: "obsolete" },
      persisted: { rendering: "ssg" },
    }).resolved.rendering,
    "ssg",
  )
})

test("static projections prune equivalent branches before reaching the work budget", () => {
  const names = Array.from({ length: 14 }, (_, index) => "option" + index)
  const definitions: DimensionDefinitions = {
    ...Object.fromEntries(names.map((name) => [name, { values: ["off", "on"], default: "off" }])),
    projection: {
      values: ["mixed", "allOff", "allOn"],
      default: "mixed",
      defaults: [
        { value: "allOff", when: Object.fromEntries(names.map((name) => [name, "off"])) },
        { value: "allOn", when: Object.fromEntries(names.map((name) => [name, "on"])) },
      ],
    },
  }
  const registry = createDimensionRegistry(
    [intro],
    [{ owner: { kind: "project" }, source: "docs.config.ts", definitions }],
  )
  const keys = new Set(["projection"])
  const result = registry.projections(intro.identity, keys, {}, 3)
  assert.deepEqual(result.current, { projection: "allOff" })
  assert.deepEqual(result.variants.map(({ context }) => context.projection).sort(), [
    "allOn",
    "mixed",
  ])
  for (const variant of result.variants)
    assert.equal(
      registry.resolve(intro.identity, variant.requested).effective.projection,
      variant.context.projection,
    )
  assert.throws(() => registry.projections(intro.identity, keys, {}, 2), /up to 2 reading contexts/)
})

test("sparse profiles and compatibility prune impossible projections before either limit", () => {
  const values = Array.from({ length: 32 }, (_, index) => "v" + index)
  const axis = { kind: "preference" as const, values }
  const profiles = Object.fromEntries(values.map((id) => [id, { runtime: id, framework: id }]))
  const registry = createDimensionRegistry([intro], [], {
    axes: { runtime: axis, framework: axis, mode: { kind: "preference", values: ["ssg", "ssr"] } },
    order: [],
    profiles,
    compatibility: [{ when: not({ runtime: "v0" }), allow: { mode: ["ssg"] } }],
  })
  const keys = new Set(["runtime", "framework", "mode"])
  const result = registry.projections(intro.identity, keys, {}, 33)
  assert.deepEqual(result.current, { runtime: "v0", framework: "v0", mode: "ssg" })
  assert.deepEqual(
    result.variants.map(({ context }) => context),
    [
      { runtime: "v0", framework: "v0", mode: "ssr" },
      ...values.slice(1).map((id) => ({ runtime: id, framework: id, mode: "ssg" })),
    ],
  )
  assert.throws(
    () => registry.projections(intro.identity, keys, {}, 32),
    /up to 32 reading contexts/,
  )
  const pinned = registry.projections(intro.identity, new Set(["framework", "mode"]), {
    runtime: "v4",
  })
  assert.deepEqual(pinned, { current: { framework: "v4", mode: "ssg" }, variants: [] })
})

test("transient fallback preserves persisted intent across inactivation and reactivation", () => {
  const records = new Map<string, string>()
  const persistence = createPersistenceRuntime({
    projectId: "conditional-dimensions",
    adapters: [
      {
        id: "local",
        read: (key) => records.get(key),
        write: (key, entry) => {
          records.set(key, entry)
        },
        remove: (key) => {
          records.delete(key)
        },
      },
    ],
  })
  const runtime = createDimensionRuntime(publication, { persistence })
  const observed: unknown[] = []
  runtime.subscribe(() => observed.push(runtime.inspect(intro.identity).effective))
  runtime.select(intro.identity, "framework", "react")
  runtime.select(intro.identity, "product", "sdk")
  assert.equal(runtime.inspect(intro.identity).resolved.framework, undefined)
  assert.equal(runtime.inspect(intro.identity).persisted.framework, "react")
  assert.throws(() => runtime.select(intro.identity, "framework", "next"), {
    code: "DOCS_CONTEXT_UNAVAILABLE",
  })
  runtime.select(intro.identity, "product", "framework")
  assert.equal(runtime.inspect(intro.identity).resolved.framework, "react")
  assert.deepEqual(observed.at(-1), {
    product: "framework",
    framework: "react",
    rendering: "ssr",
    language: "tsx",
    disclosure: "expanded",
  })
  runtime.dispose()
  persistence.dispose()
})

test("graph diagnostics identify unknown dimensions, values, illegal owners, and cycles", () => {
  const failure = (definitions: DimensionDefinitions, pattern: RegExp) =>
    assert.throws(
      () =>
        createDimensionRegistry(publication.documents, [
          ...declarations,
          { owner: { kind: "project" }, source: "extension.ts", definitions },
        ]),
      pattern,
    )
  failure({ extra: { values: ["yes"], when: { missing: "no" } } }, /Unknown dimension missing/)
  failure({ extra: { values: ["yes"], when: { product: "missing" } } }, /Unknown value missing/)
  failure({ extra: { values: ["yes"], when: { language: "tsx" } } }, /outside this scope/)
  failure({ extra: { values: ["yes"], when: { extra: "yes" } } }, /depend on itself/)
  failure(
    {
      left: { values: ["yes"], when: { right: "yes" } },
      right: { values: [{ id: "yes", when: { left: "yes" } }] },
    },
    /project:left → project:right → project:left/,
  )
})

test("SSR and a live scoped Context use the same conditional graph without losing choices", async () => {
  const { registry } = createDimensionInspector(publication)
  const contract = dimensionContext(registry.definitions(intro.identity), undefined, {
    identity: intro.identity,
    policy: registry.policyFor(intro.identity),
  })!
  const snapshot = await createRequestContextSnapshot(contract, {
    projectId: "conditional-dimensions",
    url: new URL("https://example.com/guide/intro/?ctx.framework=react"),
  })
  assert.equal(snapshot.values.rendering, "ssr")
  assert.equal(snapshot.values.language, "tsx")
  const lifetime = new AbortController()
  const { root } = createContextBridge(contract, {
    signal: lifetime.signal,
    requested: snapshot.requested,
  })
  assert.equal(root.get("rendering"), "ssr")
  assert.deepEqual(root.options("language"), ["tsx"])
  root.set("product", "sdk")
  assert.equal(root.get("framework"), null)
  assert.deepEqual(root.options("rendering"), [])
  root.set("product", "framework")
  assert.equal(root.get("framework"), "react")
  assert.equal(root.get("rendering"), "ssr")
  lifetime.abort()
})

test("an external Extension publishes conditional Markdown with the same Reader and semantic projection", async (t) => {
  const { mkdir, mkdtemp, readFile, rm, writeFile } = await import("node:fs/promises")
  const { dirname, join, resolve } = await import("node:path")
  const { openPinnedReader } = await import("@docs-sdk-dev/reader")
  const { createHash } = await import("node:crypto")
  const { publishDocumentation } = await import("../packages/cli/src/dependency.js")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/conditional-dimensions-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function put(relative: string, content: string) {
    const path = join(root, relative)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, content)
  }
  await put("package.json", '{"name":"conditional-publication","version":"1.0.0"}')
  await put(
    "docs.config.ts",
    `
    export default { dimensions: {
      workflow: { kind: "preference", values: ["online", "offline"], default: "online" }
    } }
  `,
  )
  await put(
    "node_modules/external-runtime/index.js",
    `
    export default {
      id: "external.runtime", version: "1.0.0",
      dimensions: {
        engine: {
          kind: "preference",
          values: ["local", { id: "remote", when: { workflow: "online" } }],
          when: { workflow: "online" },
          defaults: [{ value: "remote", when: { workflow: "online" } }],
        }
      }
    }
  `,
  )
  await put(
    "node_modules/external-runtime/package.json",
    '{"name":"external-runtime","type":"module","exports":"./index.js"}',
  )
  await put("content/extensions/runtime.extension.ts", 'export { default } from "external-runtime"')
  await put(
    "content/pages/guide/start.md",
    `# Start

<ContextContent>
<When engine="remote">

## Remote deployment

</When>
<When engine="local">

## Local deployment

</When>
<When>

## Offline procedure

</When>
</ContextContent>
`,
  )
  const release = await publishDocumentation({
    root,
    output: join(root, "dist/release"),
    exports: { start: { scope: "guide", id: "start" } },
  })
  const { reader, manifest } = await openPinnedReader(release.inventoryRevision, {
    readBytes: (path) => readFile(join(release.directory, path)),
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
  })
  assert.ok(manifest.dimensionGraph?.length)
  const page = manifest.documents[0]!
  assert.equal(reader.context(page.identity).resolved.engine, "remote")
  const normal = await reader.read(page.identity, undefined, undefined, {})
  assert.match(normal?.markdown ?? "", /Remote deployment/)
  const offline = { workflow: "offline", engine: "remote" }
  assert.equal(reader.context(page.identity, { requested: offline }).resolved.engine, undefined)
  assert.deepEqual(factContext(reader, "section:guide/start#body", offline), {
    workflow: "offline",
  })
  const disconnected = await reader.read(page.identity, undefined, undefined, offline)
  assert.match(disconnected?.markdown ?? "", /Offline procedure/)
  assert.doesNotMatch(disconnected?.markdown ?? "", /Remote deployment/)
  assert.ok(
    reader
      .outline(page.identity, "full", offline)
      ?.some(({ text }) => text === "Offline procedure"),
  )
})

test("cookie SSR retains a dormant preference and restores it in an eligible request", async () => {
  const { contextDimensionBindings } = await import("@docs-sdk-dev/web/context-bridge")
  const { createCookiePersistenceAdapter } = await import("@docs-sdk-dev/web/persistence")
  const withCookie = {
    ...publication,
    dimensionDeclarations: [
      {
        owner: { kind: "project" as const },
        source: "docs.config.ts",
        definitions: { ...axes, framework: { ...axes.framework, persistence: "cookie" as const } },
      },
      declarations[1]!,
    ],
  }
  const { registry } = createDimensionInspector(withCookie)
  const visible = registry.definitions(intro.identity)
  const contract = dimensionContext(visible, undefined, {
    identity: intro.identity,
    policy: registry.policyFor(intro.identity),
  })!
  const bindings = contextDimensionBindings(contract, visible)
  let cookie = ""
  const runtime = createPersistenceRuntime({
    projectId: "conditional-dimensions",
    adapters: [
      createCookiePersistenceAdapter({
        readCookie: () => "",
        writeCookie: (value) => {
          cookie = value.split(";")[0]!
        },
      }),
    ],
  })
  runtime.bind({ ...bindings.framework!, validate: (value) => value }).set("react")
  runtime.dispose()
  assert.ok(cookie)
  const request = (product: string) =>
    createRequestContextSnapshot(contract, {
      projectId: "conditional-dimensions",
      bindings,
      cookie,
      url: new URL("https://example.com/guide/intro/?ctx.product=" + product),
    })
  const inactive = await request("sdk")
  assert.equal(inactive.values.framework, null)
  assert.equal(inactive.persisted?.framework, "react")
  const hydration = new AbortController()
  const { root } = createContextBridge(contract, {
    signal: hydration.signal,
    values: inactive.values,
  })
  assert.equal(root.get("framework"), null)
  assert.equal(root.get("product"), "sdk")
  hydration.abort()
  const active = await request("framework")
  assert.equal(active.values.framework, "react")
  assert.equal(active.values.rendering, "ssr")
})

test("an inactive edition cannot satisfy a pinned route or appear in navigation", async () => {
  const { createReader, documentKey } = await import("@docs-sdk-dev/reader")
  const source = {
    ...intro,
    key: documentKey(intro.identity),
    title: "Main",
    markdown: "main.md",
    sections: [],
    mode: "markdown" as const,
    provenance: [],
  }
  const identity = { scope: "guide", id: "versioned", dimensions: { version: "v2" } }
  const versioned = {
    ...source,
    key: documentKey(identity),
    title: "Conditional version",
    identity,
    route: "/guide/versioned/",
  }
  const baselineAxes: DimensionDefinitions = {
    product: axes.product,
    version: { values: ["v2"], when: { product: "framework" } },
  }
  const manifest = {
    buildRevision: "test",
    schemaVersion: 1 as const,
    documents: [source, versioned],
    navigationViews: [
      {
        name: "sidebar",
        context: {},
        reads: [],
        nodes: [source, versioned].map((page) => ({
          id: "sidebar/" + page.identity.id,
          document: page.key,
          title: page.title,
          kind: "document",
          route: page.route,
        })),
      },
    ],
    dimensionDeclarations: [
      { owner: { kind: "project" as const }, definitions: baselineAxes, source: "docs.config.ts" },
    ],
  }
  const reader = createReader(manifest, async () => "")
  const requested = { product: "sdk", version: "v2" }
  assert.equal(
    reader.context(versioned.identity, {
      edition: versioned.identity.dimensions,
      requested,
    }).status,
    "unavailable",
  )
  assert.equal(reader.projection(versioned.identity, requested), null)
  assert.doesNotMatch(
    JSON.stringify(reader.navigation(source.identity, "sidebar", undefined, requested)),
    /Conditional version/,
  )
  assert.match(
    JSON.stringify(
      reader.navigation(source.identity, "sidebar", undefined, { product: "framework" }),
    ),
    /Conditional version/,
  )
})
