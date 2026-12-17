import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import {
  createResourceRuntime,
  defineDerivation,
  type ResourceProject,
} from "@docs-sdk-dev/core/resources"
import { buildSite, operations } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"
import { openPinnedReader, createSemanticLoader } from "@docs-sdk-dev/reader"

const target = { id: "snippet:hello", context: { format: "upper" } }
const source = { id: target.id, context: { format: "plain" }, source: "input.txt" }
function definition(): ResourceProject {
  return defineDerivation({
    id: "greetings",
    inputs: [source],
    targets: [target],
    revision: { implementation: "impl-a", configuration: "config-a", environment: "env-a" },
    steps: [
      {
        id: "upper",
        version: "1",
        kind: "snippet",
        from: source.context,
        to: target.context,
        transform: (text) => text.toUpperCase(),
      },
    ],
    validation: {
      id: "greeting",
      version: "2",
      inputs: ["min.txt"],
      validate(text, host) {
        if (text.length < Number(host.inputs.get("min.txt"))) throw Error("Too short")
      },
    },
  })
}
test("pinned JSON plans bind input, implementation, configuration, environment and independent target validation", async () => {
  let calls = 0
  const project = definition(),
    step = project.steps[0]!
  step.transform = (text, host) => {
    calls++
    host.stage("index.txt", text)
    return text.toUpperCase()
  }
  const runtime = createResourceRuntime(project)
  const values: Record<string, string> = { "input.txt": "hello", "min.txt": "3" }
  const read = async (path: string) => ({ text: values[path]!, revision: digest(values[path]!) })
  const pin = JSON.parse(JSON.stringify(await runtime.plan(target, read))) as Awaited<
    ReturnType<typeof runtime.plan>
  >
  assert.equal(calls, 0)
  const run = await runtime.execute(pin, read)
  assert.equal(run.status, "materialized")
  if (run.status !== "materialized") throw Error("missing output")
  assert.deepEqual(run.output.files, [{ path: "index.txt", text: "hello" }])
  assert.equal((await runtime.validate(pin, run.output, read)).status, "valid")
  assert.equal((await runtime.validate(pin, { ...run.output, text: "x" }, read)).status, "invalid")
  assert.equal(calls, 1)
  assert.deepEqual(run.output.generation?.checks, [{ id: "greeting", version: "2" }])
  for (const key of ["implementation", "configuration", "environment"] as const) {
    const before = project.revision![key]!
    project.revision![key] = before + "-changed"
    assert.equal((await runtime.execute(pin, read)).status, "stale")
    await runtime.materialize(target, read)
    project.revision![key] = before
  }
  assert.equal(calls, 4)
  project.revision!.validator = "new-host-validator"
  assert.equal((await runtime.execute(pin, read)).status, "stale")
  delete project.revision!.validator
  project.validation!.version = "3"
  assert.equal((await runtime.execute(pin, read)).status, "stale")
  project.validation!.version = "2"
  values["min.txt"] = "8"
  assert.equal((await runtime.execute(pin, read)).status, "stale")
  const failed = await runtime.execute(await runtime.plan(target, read), read)
  assert.equal(failed.status, "failed")
  if (failed.status === "failed") assert.equal(failed.diagnostics[0]!.source, "greeting")
  values["min.txt"] = "3"
  assert.equal((await runtime.execute(pin, read)).status, "materialized")
})

test("concurrent callers share generation; cancelling one subscriber preserves the other and cancelled work can retry", async () => {
  let calls = 0
  let release!: () => void
  let started!: () => void
  const ready = new Promise<void>((resolve) => {
    started = resolve
  })
  const wait = new Promise<void>((resolve) => {
    release = resolve
  })
  const project = definition()
  project.steps[0]!.transform = async (text, host) => {
    calls++
    started()
    await wait
    host.signal!.throwIfAborted()
    return text.toUpperCase()
  }
  const runtime = createResourceRuntime(project)
  const read = async (path: string) => ({
    text: path === "min.txt" ? "1" : "hello",
    revision: path,
  })
  const pin = await runtime.plan(target, read)
  const cancelled = new AbortController()
  const first = runtime.execute(pin, read, cancelled.signal),
    second = runtime.execute(pin, read, new AbortController().signal)
  await ready
  cancelled.abort()
  release()
  assert.equal((await first).status, "cancelled")
  assert.equal((await second).status, "materialized")
  assert.equal(calls, 1)
  assert.equal((await runtime.execute(pin, read, AbortSignal.abort())).status, "cancelled")
  assert.equal((await runtime.execute(pin, read)).status, "materialized")
})

test(
  "cancelling the final subscriber abandons its staged work and permits a fresh run",
  { timeout: 3000 },
  async () => {
    const project = definition()
    let calls = 0
    let notify!: () => void
    const started = new Promise<void>((resolve) => {
      notify = resolve
    })
    project.steps[0]!.transform = async (text, host) => {
      if (++calls === 1) {
        host.stage("old.txt", "abandoned")
        notify()
        await new Promise<void>((_, reject) =>
          host.signal!.addEventListener("abort", () => reject(Error("cancelled")), { once: true }),
        )
      }
      return text.toUpperCase()
    }
    const runtime = createResourceRuntime(project)
    const read = async (path: string) => ({
      text: path === "min.txt" ? "1" : "hello",
      revision: path,
    })
    const pin = await runtime.plan(target, read)
    const controller = new AbortController()
    const first = runtime.execute(pin, read, controller.signal)
    await started
    controller.abort()
    assert.equal((await first).status, "cancelled")
    const retry = await runtime.execute(pin, read)
    assert.equal(retry.status, "materialized")
    if (retry.status === "materialized") assert.deepEqual(retry.output.files ?? [], [])
    assert.equal(calls, 2)
  },
)

test("a project replays CLI plans, validates the staged output, and publishes resource and template generation evidence to a pinned Reader", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/derivation-contract-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "input.txt"), "hello")
  await writeFile(
    join(root, "docs.config.ts"),
    `import { inlineSource } from "@docs-sdk-dev/core/sources";

import {defineDerivation,resourceSource} from "@docs-sdk-dev/core/resources"
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { defineTemplate, defineDerivedSection } from "@docs-sdk-dev/core/authoring"
export default {sources:[resourceSource(defineDerivation({id:"demo",inputs:[{id:"snippet:hello",context:{format:"plain"},source:"input.txt"}],
  targets:[{id:"snippet:hello",context:{format:"upper"}}],steps:[{id:"upper",version:"1",kind:"snippet",from:{format:"plain"},to:{format:"upper"},transform:(text,host)=>{host.stage("result.txt",text.toUpperCase());return text.toUpperCase()}}],
  validation:{id:"nonempty",version:"1",when:{format:"upper"},validate(text,host){if(!text.trim() || host.files.get("result.txt")!==text)throw Error("Need text")}}}))],
  collections:[defineCollection({id:"guide",scope:"guide",source:"input.txt",from: inlineSource(() => [{id:"answer",title:"Answer",data:{label:"Result"}}]),
    template:defineTemplate({id:"answer",source:"docs.config.ts",sections:[defineDerivedSection({id:"body",inputs:({data})=>data.label,
      revision:{implementation:"2",validator:"1"},dependencies:()=>[{source:"editorial",revision:"7"}],generate:label=>({markdown:label}),
      validate(value){if(!value.markdown)throw Error("Expected a label")}})]})})]}`,
  )
  const input = { provider: "demo", id: target.id, context: target.context }
  const run = (id: string, input: unknown) =>
    operations.find((op) => op.id === id)!.run(input as never, { root }) as Promise<{
      plan: unknown
      text: string
      status: string
      files: unknown[]
    }>
  const { plan } = await run("resources.plan", input)
  const result = await run("resources.materialize", {
    ...input,
    plan: JSON.parse(JSON.stringify(plan)) as unknown,
  })
  assert.equal(result.text, "HELLO")
  assert.equal(
    (await run("resources.validate", { ...input, plan, output: result })).status,
    "valid",
  )
  assert.equal(
    (await run("resources.validate", { ...input, plan, output: { ...result, files: [] } })).status,
    "invalid",
  )
  const build = await buildSite(root)
  const directory = join(root, build.directory)
  const snapshot = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(join(directory, path)),
  })
  const facts = createSemanticLoader(snapshot.manifest.semantic!, snapshot.readText)
  for (const [id, context, generator] of [
    [target.id, target.context, "demo"],
    ["section:guide/answer#body", {}, "answer/body"],
  ] as const) {
    const record = await facts.resolve(id, context)
    assert.equal(record.status, "exact")
    if (record.status === "exact") {
      const data = record.value.data as {
        generation: { generator?: string; plan?: { generation: { generator: string } } }
      }
      assert.equal(
        data.generation.plan?.generation.generator ?? data.generation.generator,
        generator,
      )
    }
  }
  await writeFile(join(root, "input.txt"), "")
  assert.equal((await run("resources.materialize", { ...input, plan })).status, "stale")
  await assert.rejects(buildSite(root), /Need text/)
  assert.equal(digest(await readFile(join(directory, "artifacts.json"))), build.inventoryRevision)
})
