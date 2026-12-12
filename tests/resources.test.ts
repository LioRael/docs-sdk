import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import {
  createResourceRuntime,
  type ResourceProject,
  type ResourceStep,
} from "@docs-sdk-dev/core/resources"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { buildSite, operations } from "../packages/cli/src/operations.ts"
import { createPageAssemblyCache, digest } from "../packages/node/src/project.ts"

const source = { id: "snippet:greeting", context: { format: "plain" }, source: "source.txt" }
const request = { id: source.id, context: { format: "sentence" } }
const first: ResourceStep = {
  id: "capitalise",
  version: "1",
  kind: "snippet",
  from: { format: "plain" },
  to: { format: "upper" },
  transform: (text) => text.toUpperCase(),
}
const second: ResourceStep = {
  id: "punctuate",
  version: "2",
  kind: "snippet",
  from: { format: "upper" },
  to: { format: "sentence" },
  inputs: ["suffix.txt"],
  transform: (text, ctx) => text + ctx.inputs.get("suffix.txt"),
  validate: (text) => {
    if (!text.endsWith("!")) throw Error("Missing exclamation mark")
  },
}
const project: ResourceProject = {
  id: "snippets",
  sources: [source],
  steps: [first, second],
  targets: [request],
}

test("plan identifies alternatives and cycles without executing a transformer", () => {
  const never = () => {
    throw Error("unexpected execution")
  }
  const steps = [first, { ...first, id: "alternate" }, second].map((step) => ({
    ...step,
    transform: never,
  }))
  const forward = createResourceRuntime({ ...project, steps }).plan(request)
  assert.equal(forward.status, "ambiguous")
  assert.deepEqual(
    createResourceRuntime({ ...project, steps: steps.reverse() }).plan(request),
    forward,
  )
  const preferred = { ...first, id: "preferred", priority: 1 }
  const path = createResourceRuntime({ ...project, steps: [first, second, preferred] }).plan(
    request,
  )
  assert.deepEqual("steps" in path && path.steps, ["preferred", "punctuate"])
  const back = { ...second, to: source.context }
  assert.equal(
    createResourceRuntime({ ...project, steps: [first, back] }).plan(request).status,
    "cycle",
  )
  assert.equal(
    createResourceRuntime(project).plan({ ...request, context: { framework: "vue" } }).status,
    "unavailable",
  )
  const override = createResourceRuntime({
    ...project,
    sources: [source, { ...request, source: "override.txt" }],
  })
  assert.equal(override.plan(request).status, "authored")
  assert.equal(createResourceRuntime(project).plan(request).status, "generatable")
})

test("materialization verifies changed dependency bytes and coalesces concurrent work", async () => {
  let calls = 0
  const resources = createResourceRuntime({
    ...project,
    steps: [
      {
        ...first,
        transform(text) {
          calls++
          return text.toUpperCase()
        },
      },
      second,
    ],
  })
  const inputs: Record<string, string> = { "source.txt": "hello", "suffix.txt": "!" }
  const read = async (path: string) => ({ text: inputs[path]!, revision: digest(inputs[path]!) })
  const [one, two] = await Promise.all([
    resources.materialize(request, read),
    resources.materialize(request, read),
  ])
  assert.equal(calls, 1)
  assert.deepEqual(one, two)
  assert.equal(one.text, "HELLO!")
  assert.deepEqual(
    one.steps.map((step) => step.id),
    ["capitalise", "punctuate"],
  )
  inputs["suffix.txt"] = "."
  await assert.rejects(resources.materialize(request, read), /Missing exclamation/)
  inputs["suffix.txt"] = "!!"
  assert.equal((await resources.materialize(request, read)).text, "HELLO!!")
  assert.equal(calls, 1, "editing a downstream input does not repeat the upstream transformer")
  await assert.rejects(resources.materialize(request, read, AbortSignal.abort()))
})

test("a real project publishes only declared and validated resource variants for an independent Reader", async (t) => {
  const folder = resolve(".docs-sdk")
  await mkdir(folder, { recursive: true })
  const root = await mkdtemp(join(folder, "derived-resource-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"), { recursive: true })
  await writeFile(join(root, "content/greeting.txt"), "hello")
  const metadata = JSON.stringify({ "snippet:hello": { title: "Greeting" } })
  const overlay = JSON.stringify({
    $overlay: [{ path: ["snippet:hello", "title"], value: "Uppercase greeting", from: "Greeting" }],
  })
  await mkdir(join(root, "content/@format=upper"), { recursive: true })
  await writeFile(join(root, "content/greeting.data.json"), metadata)
  await writeFile(join(root, "content/@format=upper/greeting.data.json"), overlay)
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { resourceSource } from "@docs-sdk-dev/core/resources"
import { fromJsonSchema } from "@docs-sdk-dev/core"
import { publish } from "@docs-sdk-dev/node/config"
export default { publication: { targets: [publish.semantic()] }, sources: [resourceSource({
  id: "greetings", sources: [{id:"snippet:hello", context:{format:"plain"}, source:"content/greeting.txt"}],
  steps: [{id:"upper", kind:"snippet", version:"1", from:{format:"plain"}, to:{format:"upper"}, transform: text => text.toUpperCase(),validate: text => { if(text.includes("INVALID")) throw Error("Invalid greeting") }}],
  targets: [{id:"snippet:hello",context:{format:"upper"}}],
  data: {path:"content/greeting.data.json",schema:fromJsonSchema({
    type:"object",additionalProperties:{
      type:"object",required:["title"],additionalProperties:false,properties:{title:{type:"string"}}
    }
  })}
})] }`,
  )
  const input = { provider: "greetings", id: "snippet:hello", context: { format: "upper" } }
  const run = (id: string) => operations.find((op) => op.id === id)!.run(input as never, { root })
  const explained = (await run("resources.plan")) as {
    status: string
    transformations: unknown[]
    matchedVariant: string
    provenance: unknown[]
  }
  assert.equal(explained.status, "generatable")
  assert.equal(explained.matchedVariant, "snippet:hello@format=plain")
  assert.deepEqual(explained.transformations, [{ id: "upper", version: "1" }])
  assert.deepEqual(explained.provenance, [
    { source: "content/greeting.txt", revision: digest("hello") },
  ])
  assert.equal(((await run("resources.materialize")) as { text: string }).text, "HELLO")
  const build = await buildSite(root)
  const pinned = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(join(root, build.directory, path)),
  })
  const coverage = (await operations
    .find((op) => op.id === "resources.coverage")!
    .run(
      {
        ...input,
        expectedInventoryRevision: build.inventoryRevision,
        contexts: [{ format: "plain" }, { format: "upper" }, { format: "html" }],
      } as never,
      { root },
    )) as {
    matchesWorkingSnapshot: boolean
    variants: { plan: { status: string }; publication: { status: string } }[]
  }
  assert.ok(coverage.matchesWorkingSnapshot)
  assert.deepEqual(
    coverage.variants.map((row) => [row.plan.status, row.publication.status]),
    [
      ["unavailable", "absent"],
      ["authored", "materialized"],
      ["generatable", "materialized"],
    ],
  )
  assert.ok(pinned.manifest.semantic)
  assert.equal(pinned.manifest.sources?.[0]?.adapter, "greetings")
  assert.deepEqual(pinned.manifest.sources?.[0]?.reads, [
    { path: "content/@format=upper/greeting.data.json", revision: digest(overlay) },
    { path: "content/greeting.data.json", revision: digest(metadata) },
    { path: "content/greeting.txt", revision: digest("hello") },
  ])
  assert.deepEqual(pinned.manifest.sources?.[0]?.records, [])
  assert.equal(pinned.manifest.documents.length, 0)
  const facts = createSemanticLoader(pinned.manifest.semantic, pinned.readText)
  const result = await facts.resolve("snippet:hello", { format: "upper" })
  assert.equal(result.status, "exact")
  if (result.status === "exact") {
    assert.deepEqual(result.value.data, {
      text: "HELLO",
      steps: [{ id: "upper", version: "1" }],
      metadata: { title: "Uppercase greeting" },
    })
    assert.ok(
      result.value.provenance.some(
        ({ source, revision }) =>
          source === "content/@format=upper/greeting.data.json" && revision === digest(overlay),
      ),
    )
    assert.equal(result.value.provenance[0]?.revision, digest("hello"))
  }
  assert.equal(
    (await facts.resolve("snippet:hello", { format: "html" })).status,
    "unsupported-context",
  )
  await writeFile(join(root, "content/greeting.txt"), "invalid")
  const failed = (await operations
    .find((op) => op.id === "resources.coverage")!
    .run(
      {
        ...input,
        verify: true,
        contexts: [{ format: "upper" }],
        expectedInventoryRevision: build.inventoryRevision,
      } as never,
      { root },
    )) as {
    matchesWorkingSnapshot: boolean
    variants: {
      verification: { status: string; message: string }
      publication: { status: string }
    }[]
  }
  assert.equal(failed.matchesWorkingSnapshot, false)
  assert.equal(failed.variants[0]?.verification.message, "Invalid greeting")
  assert.equal(failed.variants[0]?.verification.status, "failed")
  assert.equal(failed.variants[0]?.publication.status, "materialized")
})

test("snapshot discovery supports sparse layouts, metadata receipts and deterministic collisions", async () => {
  const { discover, resourceSource } = await import("@docs-sdk-dev/core/resources")
  const { sourceSession } = await import("../packages/node/src/source-session.ts")
  const inputs: Record<string, string> = {
    "examples/react/css/buttons/basic.tsx": "react CSS",
    "examples/solid/css/buttons/basic.tsx": "solid CSS",
    "examples/react/css/ignore.tsx": "excluded",
    "items.json": JSON.stringify([
      {
        id: "example:buttons/basic",
        context: { framework: "react", styling: "tailwind" },
        source: "other.ts",
      },
    ]),
    "other.ts": "react Tailwind",
  }
  const read = async (path: string) => ({ text: inputs[path]!, revision: digest(inputs[path]!) })
  const fileSource = discover.files({
    root: "examples",
    pattern: "{framework}/{styling}/{id:**}.tsx",
    exclude: ["**/ignore.tsx"],
    map({ file, captures }) {
      return {
        id: "example:" + captures.id,
        context: { framework: captures.framework!, styling: captures.styling! },
        source: file,
      }
    },
  })
  const source = resourceSource({
    id: "widgets",
    sources: [],
    discover: [fileSource, discover.metadata(["items.json"])],
    steps: [],
    targets: [],
  })
  const snapshot = { files: Object.keys(inputs), read }
  const run = () =>
    sourceSession(read, [...snapshot.files].sort(), undefined, [], true).publish([
      { id: "widgets", from: source },
    ])
  const before = await run()
  assert.equal(before.facts.length, 3)
  assert.ok(before.receipts[0]?.reads.some((input) => input.path === "items.json"))
  snapshot.files.reverse()
  assert.deepEqual(await run(), before)
  inputs["items.json"] = JSON.stringify([
    {
      id: "example:buttons/basic",
      context: { framework: "solid", styling: "css" },
      source: "other.ts",
    },
  ])
  await assert.rejects(run, { code: "DOCS_RESOURCE_INVALID" })
})

test("sparse named profiles and compatibility rules distinguish an illegal combination from a missing resource", async () => {
  const { validateContext, availableContextValues } = await import("@docs-sdk-dev/reader")
  const policy = {
    dimensions: {
      framework: { values: ["react", "solid", "vue"] },
      style: { values: ["css", "tokens"] },
    },
    profiles: {
      reactCSS: { framework: "react", style: "css" },
      solidCSS: { framework: "solid", style: "css" },
      vueTokens: { framework: "vue", style: "tokens" },
    },
    compatibility: [{ when: { framework: "vue" }, allow: { style: ["tokens"] } }],
  }
  assert.deepEqual(availableContextValues(policy, "framework", { style: "css" }), [
    "react",
    "solid",
  ])
  assert.equal(validateContext(policy, { framework: "vue", style: "css" }).valid, false)
  const resources = createResourceRuntime({ ...project, policy })
  assert.equal(
    resources.plan({ ...request, context: { framework: "vue", style: "tokens" } }).status,
    "unavailable",
  )
  assert.equal(
    resources.plan({ ...request, context: { framework: "vue", style: "css" } }).status,
    "incompatible",
  )
})

test("resource selection honors conditional axes and values before and after registration", async () => {
  const { availableContextValues, createDimensionInspector, defineDimensions, validateContext } =
    await import("@docs-sdk-dev/reader")
  const dimensions = defineDimensions({
    runtime: { kind: "preference", values: ["node", "edge"] },
    mode: {
      kind: "preference",
      values: ["static", { id: "streaming", when: { runtime: "node" } }],
    },
    region: { kind: "preference", values: ["local"], when: { runtime: "node" } },
  })
  const identity = { scope: "guide", id: "runtime", dimensions: {} }
  const reader = createDimensionInspector({
    documents: [{ identity, route: "/guide/runtime/" }],
    dimensionPolicy: { axes: dimensions, order: [] },
  })
  const requested = { runtime: "edge", mode: "streaming" }
  const { effective } = reader.inspect(identity, { requested })
  assert.deepEqual(effective, { runtime: "edge", mode: "static" })
  for (const policy of [{ dimensions }, reader.registry.policyFor(identity)]) {
    assert.deepEqual(availableContextValues(policy, "region", effective), [])
    assert.deepEqual(availableContextValues(policy, "mode", requested), ["static"])
    assert.equal(validateContext(policy, { ...effective, region: "local" }).valid, false)
    const resources = createResourceRuntime({
      ...project,
      policy,
      steps: [],
      sources: ["static", "streaming"].map((mode) => ({ ...source, context: { mode } })),
    })
    const plan = (context: Record<string, string>) => resources.plan({ id: source.id, context })
    assert.equal(plan(requested).status, "incompatible")
    assert.equal(plan(effective).status, "authored")
    assert.equal(plan({ ...requested, runtime: "node" }).status, "authored")
  }
})

test("the Site profile publishes executable Vite entries, styles and pinned build inputs only for matched variants", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(join(directory, "resource-bundle-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"), { recursive: true })
  await writeFile(join(root, "content/accent.css"), ".example { color: rebeccapurple }")
  await writeFile(
    join(root, "content/message.ts"),
    'import "./accent.css"; export const message: string = "built by profile"',
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { resourceSource } from "@docs-sdk-dev/core/resources"
import { viteBuildProfile } from "@docs-sdk-dev/site/build-profile"
import { publish } from "@docs-sdk-dev/node/config"
export default { publication: { targets: [publish.semantic()] }, sources: [resourceSource({
  id:"demo", steps:[], targets:[],
  sources:[{id:"example:message",context:{framework:"web"},source:"content/message.ts"}],
  buildProfiles:[viteBuildProfile({id:"web",version:"1",kind:"example",match:{framework:"web"},inputs:["content/accent.css"]}),
    {id:"absent",version:"1",kind:"example",match:{framework:"other"},inputs:["missing.txt"],build(){throw Error("unused profile ran")}}]
})] }`,
  )
  const build = await buildSite(root)
  const pinned = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(join(root, build.directory, path)),
  })
  assert.ok(pinned.manifest.semantic)
  const result = await createSemanticLoader(pinned.manifest.semantic, pinned.readText).resolve(
    "example:message",
    { framework: "web" },
  )
  assert.equal(result.status, "exact")
  if (result.status !== "exact") return
  const { bundle } = result.value.data as {
    bundle: import("@docs-sdk-dev/core/resources").ResourceBundle
  }
  assert.equal(bundle.profile, "web")
  assert.equal(bundle.sourceFile, "content/message.ts")
  assert.equal(bundle.environment[0]?.revision, digest(".example { color: rebeccapurple }"))
  assert.equal(bundle.css?.length, 1)
  assert.match(await pinned.readText(bundle.css![0]!), /\.example/)
  const code = await pinned.readText(bundle.entry)
  assert.equal(
    (await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"))).message,
    "built by profile",
  )
})

test("incremental template generation recomputes only sections with changed selected inputs", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(join(directory, "derived-sections-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"), { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    `import { inlineSource } from "@docs-sdk-dev/core/sources";

import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { defineTemplate, defineDerivedSection } from "@docs-sdk-dev/core/authoring"
import { publish } from "@docs-sdk-dev/node/config"
export default { publication: {targets:[publish.markdown()]}, collections: [defineCollection({
  id:"snippets", scope:"snippets", source:"content/input.md",
  template: defineTemplate({ id:"snippet", source:"docs.config.ts", sections:["heading","example"].map(id => defineDerivedSection({
    id, inputs: ({data})=>data[id], generate: value=>({ markdown:value })
  })) }), from: inlineSource(async ({read}) => [{id:"a",title:"A",data:JSON.parse((await read("content/input.md")).text)}])
})] }`,
  )
  const write = (example: string) =>
    writeFile(join(root, "content/input.md"), JSON.stringify({ heading: "Same", example }))
  const cache = createPageAssemblyCache()
  await write("First")
  await buildSite(root, undefined, cache)
  const before = cache.generation.stats()
  await write("Changed")
  const incremental = await buildSite(root, undefined, cache)
  const after = cache.generation.stats()
  assert.equal(after.misses - before.misses, 1)
  assert.ok(after.hits > before.hits)
  const clean = await buildSite(root)
  assert.equal(incremental.inventoryRevision, clean.inventoryRevision)
})

test("incomparable matches require disambiguation even when they constrain different numbers of axes", () => {
  const a = { ...source, context: { language: "ts", framework: "react" } }
  const b = { ...source, context: { style: "css" } }
  const context = { ...a.context, ...b.context }
  const plan = (sources: ResourceProject["sources"]) =>
    createResourceRuntime({ ...project, sources }).plan({ id: source.id, context })
  assert.equal(plan([a, b]).status, "ambiguous")
  assert.deepEqual(plan([a, b]), plan([b, a]))
  const preferred = { ...b, priority: 2 }
  assert.deepEqual(plan([preferred, a]), {
    status: "authored",
    source: preferred,
    steps: [],
    context: b.context,
  })
  const exact = { ...source, context }
  assert.deepEqual(plan([a, preferred, exact]), {
    status: "authored",
    source: exact,
    steps: [],
    context,
  })
})

test("only an explicit fallback can use a different variant and the consumer can identify its effective context", async () => {
  const requested = { format: "legacy" }
  const resource = { id: source.id, context: requested }
  const runtime = createResourceRuntime({
    ...project,
    fallbacks: [{ id: source.id, requested, use: request.context }],
  })
  assert.equal(runtime.plan(resource).status, "fallback")
  const output = await runtime.materialize(resource, async (path) => ({
    text: path === "source.txt" ? "hello" : "!",
    revision: path,
  }))
  assert.equal(output.text, "HELLO!")
  assert.deepEqual(output.context, request.context)
  assert.deepEqual(output.fallback, {
    requestedContext: requested,
    effectiveContext: request.context,
  })
  assert.equal(
    runtime.plan({ id: source.id, context: { format: "unknown" } }).status,
    "unavailable",
  )
  const override = createResourceRuntime({
    ...project,
    sources: [...project.sources, { ...resource, source: "legacy.txt" }],
    fallbacks: [{ id: source.id, requested, use: request.context }],
  })
  assert.equal(override.plan(resource).status, "authored")
})

test("incremental discovery observes authored override addition and removal and restores the derived publication", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/override-discovery-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/resources"), { recursive: true })
  await writeFile(join(root, "content/resources/plain.md"), "hello")
  await writeFile(
    join(root, "docs.config.ts"),
    `import { discover, resourceSource } from "@docs-sdk-dev/core/resources"
import { publish } from "@docs-sdk-dev/node/config"
export default { publication:{ targets:[publish.semantic()] }, sources:[resourceSource({
 id:"messages", sources:[], discover:[discover.files({root:".",pattern:"content/resources/{format}.md",
 map:({file,captures}) => ({ id:"snippet:greeting",source:file,context:{format:captures.format} })})],
 targets:[{id:"snippet:greeting",context:{format:"upper"}}], steps:[{id:"upper",version:"1",kind:"snippet",
 from:{format:"plain"},to:{format:"upper"}, transform:text => text.toUpperCase()}]
})] }`,
  )
  const assemblies = createPageAssemblyCache()
  async function read() {
    const warm = await buildSite(root, undefined, assemblies)
    const cold = await buildSite(root)
    assert.equal(warm.inventoryRevision, cold.inventoryRevision)
    const reader = await openPinnedReader(warm.inventoryRevision, {
      sha256: digest,
      readBytes: (path) => readFile(join(root, cold.directory, path)),
    })
    const value = await createSemanticLoader(reader.manifest.semantic!, reader.readText).resolve(
      "snippet:greeting",
      { format: "upper" },
    )
    assert.equal(value.status, "exact")
    if (value.status !== "exact") throw Error("Missing greeting")
    return { fact: value.value, inventory: warm.inventoryRevision }
  }
  const initial = await read()
  assert.deepEqual(initial.fact.data, { text: "HELLO", steps: [{ id: "upper", version: "1" }] })
  const override = join(root, "content/resources/upper.md")
  await writeFile(override, "Hello, editor.")
  const authored = await read()
  assert.deepEqual(authored.fact.data, { text: "Hello, editor.", steps: [] })
  assert.equal(authored.fact.provenance[0]?.source, "content/resources/upper.md")
  await rm(override)
  assert.deepEqual(await read(), initial)
})

test("Next Build Profiles list static shared chunks separately from dynamic chunks", async () => {
  const { esbuildBuildProfile } = await import("@docs-sdk-dev/next/build-profile")
  const profile = esbuildBuildProfile({ id: "split", version: "1", kind: "example", match: {} })
  const { entries, files } = await profile.build(
    [
      {
        key: "example:split",
        file: "entry.ts",
        context: {},
        source: [],
        text: 'export { value } from "./shared.ts"; export const later = () => import("./optional.ts");',
        files: [
          { path: "shared.ts", text: 'export const value = "static shared";' },
          { path: "optional.ts", text: 'export { value as optional } from "./shared.ts";' },
        ],
      },
    ],
    new Map(),
  )
  const entry = entries["example:split"]!
  const artifacts = new Map(files.map((file) => [file.path, new TextDecoder().decode(file.bytes)]))
  assert.equal(entry.imports?.length, 1)
  assert.match(artifacts.get(entry.imports![0]!)!, /static shared/)
  assert.ok(
    entry.assets?.some(
      (path) => !entry.imports!.includes(path) && artifacts.get(path)?.includes("as optional"),
    ),
  )
  assert.match(artifacts.get(entry.entry)!, /import\(["'][^"']+["']\)/)
})
