import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { createResourceRuntime, type ResourceProject, type ResourceStep } from "@docs-sdk-dev/core/resources"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { buildSite, operations } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/cli/src/project.ts"

const source = { id: "snippet:greeting", context: { format: "plain" }, source: "source.txt" }
const request = { id: source.id, context: { format: "sentence" } }
const first: ResourceStep = { id: "capitalise", version: "1", kind: "snippet", from: { format: "plain" },
  to: { format: "upper" }, transform: text => text.toUpperCase() }
const second: ResourceStep = { id: "punctuate", version: "2", kind: "snippet", from: { format: "upper" },
  to: { format: "sentence" }, inputs: ["suffix.txt"], transform: (text, ctx) => text + ctx.inputs.get("suffix.txt"),
  validate: text => { if (!text.endsWith("!")) throw Error("Missing exclamation mark") } }
const project: ResourceProject = { id: "snippets", sources: [source], steps: [first, second], targets: [request] }

test("plan identifies alternatives and cycles without executing a transformer", () => {
  const never = () => { throw Error("unexpected execution") }
  const steps = [first, { ...first, id: "alternate" }, second].map(step => ({ ...step, transform: never }))
  const forward = createResourceRuntime({ ...project, steps }).plan(request)
  assert.equal(forward.status, "ambiguous")
  assert.deepEqual(createResourceRuntime({ ...project, steps: steps.reverse() }).plan(request), forward)
  const back = { ...second, to: source.context }
  assert.equal(createResourceRuntime({ ...project, steps: [first, back] }).plan(request).status, "cycle")
  assert.equal(createResourceRuntime(project).plan({ ...request, context: { framework: "vue" } }).status, "unavailable")
  const override = createResourceRuntime({ ...project, sources: [source, { ...request, source: "override.txt" }] })
  assert.equal(override.plan(request).status, "authored")
  assert.equal(createResourceRuntime(project).plan(request).status, "generatable")
})

test("materialization verifies changed dependency bytes and coalesces concurrent work", async () => {
  let calls = 0
  const resources = createResourceRuntime({ ...project, steps: [{ ...first, transform(text) { calls++; return text.toUpperCase() } }, second] })
  const inputs: Record<string, string> = { "source.txt": "hello", "suffix.txt": "!" }
  const read = async (path: string) => ({ text: inputs[path]!, revision: digest(inputs[path]!) })
  const [one, two] = await Promise.all([resources.materialize(request, read), resources.materialize(request, read)])
  assert.equal(calls, 1)
  assert.deepEqual(one, two)
  assert.equal(one.text, "HELLO!")
  assert.deepEqual(one.steps.map(step => step.id), ["capitalise", "punctuate"])
  inputs["suffix.txt"] = "."
  await assert.rejects(resources.materialize(request, read), /Missing exclamation/)
  inputs["suffix.txt"] = "!!"
  assert.equal((await resources.materialize(request, read)).text, "HELLO!!")
  await assert.rejects(resources.materialize(request, read, AbortSignal.abort()))
})

test("a real project publishes only declared and validated resource variants for an independent Reader", async t => {
  const folder = resolve(".docs-sdk")
  await mkdir(folder, { recursive: true })
  const root = await mkdtemp(join(folder, "derived-resource-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"), { recursive: true })
  await writeFile(join(root, "content/greeting.md"), "hello")
  await writeFile(join(root, "docs.config.ts"), `
import { resourceProvider } from "@docs-sdk-dev/core/resources"
import { publish } from "@docs-sdk-dev/cli/config"
export default { publication: { targets: [publish.semantic()] }, providers: [resourceProvider({
  id: "greetings", sources: [{id:"snippet:hello", context:{format:"plain"}, source:"content/greeting.md"}],
  steps: [{id:"upper", kind:"snippet", version:"1", from:{format:"plain"}, to:{format:"upper"}, transform: text => text.toUpperCase()}],
  targets: [{id:"snippet:hello",context:{format:"upper"}}]
})] }`)
  const input = { provider: "greetings", id: "snippet:hello", context: {format:"upper"} }
  const run = (id: string) => operations.find(op => op.id === id)!.run(input as never, { root })
  assert.equal((await run("resources.plan") as {status:string}).status, "generatable")
  assert.equal((await run("resources.materialize") as {text:string}).text, "HELLO")
  const build = await buildSite(root)
  const pinned = await openPinnedReader(build.inventoryRevision, { sha256: digest, readBytes: path => readFile(join(root, build.directory, path)) })
  assert.ok(pinned.manifest.semantic)
  const facts = createSemanticLoader(pinned.manifest.semantic, pinned.readText)
  const result = await facts.resolve("snippet:hello", { format: "upper" })
  assert.equal(result.status, "exact")
  if (result.status === "exact") {
    assert.deepEqual(result.value.data, { text: "HELLO", steps: [{ id: "upper", version: "1" }] })
    assert.equal(result.value.provenance[0]?.revision, digest("hello"))
  }
  assert.equal((await facts.resolve("snippet:hello", { format: "html" })).status, "unsupported-context")
})

test("snapshot discovery supports sparse layouts, metadata receipts and deterministic collisions", async () => {
  const { discover, resourceProvider } = await import("@docs-sdk-dev/core/resources")
  const { prepareProviders, runProviders } = await import("@docs-sdk-dev/core")
  const inputs: Record<string, string> = {
    "examples/react/css/buttons/basic.tsx": "react CSS",
    "examples/solid/css/buttons/basic.tsx": "solid CSS",
    "examples/react/css/ignore.tsx": "excluded",
    "items.json": JSON.stringify([{ id: "example:buttons/basic", context: { framework: "react", styling: "tailwind" }, source: "other.ts" }]),
    "other.ts": "react Tailwind",
  }
  const read = async (path: string) => ({ text: inputs[path]!, revision: digest(inputs[path]!) })
  const fileSource = discover.files({ root: "examples", pattern: "{framework}/{styling}/{id:**}.tsx", exclude: ["**/ignore.tsx"],
    map({ file, captures }) { return { id: "example:" + captures.id, context: { framework: captures.framework!, styling: captures.styling! }, source: file } } })
  const provider = resourceProvider({ id: "widgets", sources: [], discover: [fileSource, discover.metadata(["items.json"])], steps: [], targets: [] })
  const snapshot = { files: Object.keys(inputs), read }
  const run = async () => runProviders(await prepareProviders([provider], snapshot), read)
  const before = await run()
  assert.equal(before.entities.length, 3)
  assert.ok(before.receipts[0]?.inputs.some(input => input.source === "items.json"))
  snapshot.files.reverse()
  assert.deepEqual(await run(), before)
  inputs["items.json"] = JSON.stringify([{ id: "example:buttons/basic", context: { framework: "solid", styling: "css" }, source: "other.ts" }])
  await assert.rejects(run, { code: "DOCS_RESOURCE_INVALID" })
})

test("sparse named profiles and compatibility rules distinguish an illegal combination from a missing resource", async () => {
  const { validateContext, availableContextValues } = await import("@docs-sdk-dev/reader")
  const policy = { dimensions: { framework: { values: ["react", "solid", "vue"] }, style: { values: ["css", "tokens"] } },
    profiles: { reactCSS: { framework: "react", style: "css" }, solidCSS: { framework: "solid", style: "css" }, vueTokens: { framework: "vue", style: "tokens" } },
    compatibility: [{ when: { framework: "vue" }, allow: { style: ["tokens"] } }] }
  assert.deepEqual(availableContextValues(policy, "framework", { style: "css" }), ["react", "solid"])
  assert.equal(validateContext(policy, { framework: "vue", style: "css" }).valid, false)
  const resources = createResourceRuntime({ ...project, policy })
  assert.equal(resources.plan({ ...request, context: { framework: "vue", style: "tokens" } }).status, "unavailable")
  assert.equal(resources.plan({ ...request, context: { framework: "vue", style: "css" } }).status, "incompatible")
})

test("the Site profile publishes executable Vite entries, styles and pinned build inputs only for matched variants", async t => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(join(directory, "resource-bundle-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"), { recursive: true })
  await writeFile(join(root, "content/accent.css"), ".example { color: rebeccapurple }")
  await writeFile(join(root, "content/message.ts"), 'import "./accent.css"; export const message: string = "built by profile"')
  await writeFile(join(root, "docs.config.ts"), `
import { resourceProvider } from "@docs-sdk-dev/core/resources"
import { viteBuildProfile } from "@docs-sdk-dev/site/build-profile"
import { publish } from "@docs-sdk-dev/cli/config"
export default { publication: { targets: [publish.semantic()] }, providers: [resourceProvider({
  id:"demo", steps:[], targets:[],
  sources:[{id:"example:message",context:{framework:"web"},source:"content/message.ts"}],
  buildProfiles:[viteBuildProfile({id:"web",version:"1",kind:"example",match:{framework:"web"},inputs:["content/accent.css"]}),
    {id:"absent",version:"1",kind:"example",match:{framework:"other"},inputs:["missing.txt"],build(){throw Error("unused profile ran")}}]
})] }`)
  const build = await buildSite(root)
  const pinned = await openPinnedReader(build.inventoryRevision, { sha256: digest, readBytes: path => readFile(join(root, build.directory, path)) })
  assert.ok(pinned.manifest.semantic)
  const result = await createSemanticLoader(pinned.manifest.semantic, pinned.readText).resolve("example:message", { framework: "web" })
  assert.equal(result.status, "exact")
  if (result.status !== "exact") return
  const { bundle } = result.value.data as { bundle: import("@docs-sdk-dev/core/resources").ResourceBundle }
  assert.equal(bundle.profile, "web")
  assert.equal(bundle.environment[0]?.revision, digest(".example { color: rebeccapurple }"))
  assert.equal(bundle.css?.length, 1)
  assert.match(await pinned.readText(bundle.css![0]!), /\.example/)
  const code = await pinned.readText(bundle.entry)
  assert.equal((await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"))).message, "built by profile")
})
