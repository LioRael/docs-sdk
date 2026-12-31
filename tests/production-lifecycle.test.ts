import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test, { type TestContext } from "node:test"
import { createDocumentationEvents, type DocumentationEvent } from "@docs-sdk-dev/core/events"
import { createFeedbackBehavior } from "@docs-sdk-dev/web/feedback"
import { documentationReading } from "@docs-sdk-dev/web/reading"
import { createSearchStore } from "@docs-sdk-dev/web/search-behavior"
import { createMcpServer } from "../packages/cli/src/mcp.js"
import { verifyExamples } from "../packages/cli/src/verify-examples.js"
import { documentationReview } from "../packages/cli/src/maintenance.js"
import { buildSnapshot } from "../packages/node/src/build.js"
import { capture } from "../packages/node/src/project.js"
import { copyPlayground } from "./fixtures/playground.js"

async function fixtureRoot(t: TestContext) {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/production-lifecycle-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  return root
}

test("event delivery isolates listeners, protected content, duplicate mounts and cancellation", async () => {
  const observed: DocumentationEvent[] = []
  const errors: unknown[] = []
  const client = createDocumentationEvents("client", { onError: (_, error) => errors.push(error) })
  const unsubscribe = client.use({
    "document.read": () => {
      throw new Error("observer failed")
    },
  })
  client.subscribe((event) => {
    observed.push(event)
  })
  const lifetime = new AbortController()
  const publicEvents = { channel: client, visibility: "public", signal: lifetime.signal } as const
  const subject = { document: "document:guide/start", revision: "r1", context: { locale: "en" } }
  const first = documentationReading(publicEvents, subject, lifetime)
  const duplicate = documentationReading(publicEvents, subject, lifetime)
  first.section("install")
  duplicate.section("install")
  documentationReading({ ...publicEvents, visibility: "protected" }, subject, {})
  const canceled = client.emit("search.query", {}, publicEvents)
  lifetime.abort()
  await canceled
  assert.equal(observed.length, 0, "abort before a queued sink skips delivery")

  const page = {}
  const active = { channel: client, visibility: "public" } as const
  documentationReading(active, subject, page).section("install")
  documentationReading(active, subject, page).section("install")
  await Promise.resolve()
  assert.deepEqual(
    observed.map(({ name }) => name),
    ["document.read", "section.read"],
  )
  assert.equal(errors.length, 1)
  unsubscribe()
  await client.emit("document.read", { subject }, active)
  assert.equal(errors.length, 1)
  assert.equal(observed.at(-1)?.version, 1)
})

test("browser search and feedback record actions without the query, submission, or protected scope", async () => {
  const observed: DocumentationEvent[] = []
  const channel = createDocumentationEvents("client")
  channel.subscribe((event) => {
    observed.push(event)
  })
  const events = { channel, visibility: "public" } as const
  const search = createSearchStore({ events, search: async () => [] })
  const feedback = createFeedbackBehavior({ events, allowed: () => true, submit: () => {} })
  await search.query("an unpublished search phrase")
  assert.equal(await feedback.send("feedback with an email@example.test"), true)
  let authorized = false
  const restricted = createSearchStore({
    get events() {
      return { ...events, visibility: authorized ? "public" : "protected" } as const
    },
    search: async () => ["match"],
  })
  await restricted.query("restricted")
  authorized = true
  restricted.select("match")
  await Promise.resolve()
  assert.deepEqual(
    observed.map(({ name, data }) => [name, data]),
    [
      ["search.query", {}],
      ["search.miss", {}],
      ["feedback.submitted", {}],
    ],
  )
})

test("building compiles extension event subscriptions without publishing their code", async (t) => {
  const root = await fixtureRoot(t)
  await mkdir(resolve(root, "content/extensions"), { recursive: true })
  await writeFile(resolve(root, "content/start.md"), "# Start\n")
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export default { publication: { targets: ["semantic"] } }\n',
  )
  const target = resolve(root, ".docs-sdk-event-log")
  await writeFile(
    resolve(root, "content/extensions/events.extension.ts"),
    [
      'import { writeFile } from "node:fs/promises"',
      'export default { id: "test-events", version: "1.0.0", events: {',
      '"publication.completed": (event) => writeFile(' +
        JSON.stringify(target) +
        ", event.data.buildRevision),",
      "} }",
    ].join("\n"),
  )
  const observed: string[] = []
  const receipt = await buildSnapshot(root, await capture(root), {
    events: (event) => {
      observed.push(event.name)
    },
  })
  assert.deepEqual(observed, [
    "build.started",
    "publication.started",
    "publication.completed",
    "build.completed",
  ])
  assert.equal(await readFile(target, "utf8"), receipt.buildRevision)
  assert.doesNotMatch(
    await readFile(resolve(root, "dist/site/manifest.json"), "utf8"),
    /docs-sdk-event-log/,
  )
})

test("a real Solid prop change produces review tasks and a new verified publication", async (t) => {
  const root = await fixtureRoot(t)
  await copyPlayground(root)
  await writeFile(
    resolve(root, "docs.config.ts"),
    (await readFile("apps/playground/docs.config.ts", "utf8")).replace(
      "defineConfig({",
      'defineConfig({ publication: { targets: ["semantic"] },',
    ),
  )
  const baseline = await buildSnapshot(root, await capture(root))
  const directory = await realpath(resolve(root, "dist/site"))
  const name = resolve(root, "site/disclosure.tsx")
  const original = await readFile(name, "utf8")
  assert.match(original, /defaultOpen\?: boolean/)
  await writeFile(
    name,
    original.replace(
      "  defaultOpen?: boolean",
      "  defaultOpen?: boolean\n  /** Secondary ID for documented page wiring. */\n  secondaryId?: string",
    ),
  )

  const review = await documentationReview(root, {
    against: directory,
    baselinePin: baseline.inventoryRevision,
  })
  assert.ok(review.impact.entities.prop?.some(({ variant }) => variant.includes("#secondaryId")))
  assert.ok(
    review.tasks.some(
      ({ action, target, sectionIds }) =>
        action === "review-document" &&
        target.includes("disclosure") &&
        sectionIds?.includes("props"),
    ),
  )
  assert.equal(await realpath(resolve(root, "dist/site")), directory)
  const next = await buildSnapshot(root, await capture(root))
  assert.notEqual(next.buildRevision, baseline.buildRevision)
  assert.notEqual(next.inventoryRevision, baseline.inventoryRevision)
})

test("the pinned review quality gate can block a removed route without publishing", async (t) => {
  const root = await fixtureRoot(t)
  await mkdir(resolve(root, "content"))
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export default { publication: { targets: ["semantic"] } }\n',
  )
  await writeFile(resolve(root, "content/start.md"), "# Start\n")
  await writeFile(resolve(root, "content/retired.md"), "# Retired\n")
  const baseline = await buildSnapshot(root, await capture(root))
  const directory = await realpath(resolve(root, "dist/site"))
  await rm(resolve(root, "content/retired.md"))
  const options = { against: directory, baselinePin: baseline.inventoryRevision }
  const strict = await documentationReview(root, { ...options, gate: "strict" })
  assert.equal(strict.status, "fail")
  assert.ok(strict.gate.reasons.includes("removed-routes"))
  assert.ok(
    strict.tasks.some((task) => task.action === "restore-route" && task.target === "/retired/"),
  )
  assert.equal((await documentationReview(root, { ...options, gate: "report" })).status, "pass")
  await assert.rejects(documentationReview(root, { ...options, baselinePin: "0".repeat(64) }))
  assert.equal(await realpath(resolve(root, "dist/site")), directory)
})

test("MCP sinks see successful reads and retrieval revisions only in public scope", async (t) => {
  const root = await fixtureRoot(t)
  await mkdir(resolve(root, "content/guide"), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export default { publication: { targets: ["search"] } }\n',
  )
  await writeFile(
    resolve(root, "content/guide/start.md"),
    "# Start\n\nInstall the toolkit first.\n",
  )
  const build = await buildSnapshot(root, await capture(root))
  const observed: DocumentationEvent[] = []
  const channel = createDocumentationEvents("server")
  channel.subscribe((event) => {
    observed.push(event)
  })
  for (const visibility of ["public", "protected"] as const) {
    const mcp = createMcpServer({
      root,
      advanced: true,
      allow: ["read"],
      events: { channel, visibility },
    })
    for (const [name, args] of [
      ["docs_search", { query: "toolkit" }],
      ["docs_read", { identity: { scope: "guide", id: "start" } }],
      ["docs_read", { identity: { scope: "guide", id: "unknown" } }],
    ] as const)
      await mcp.handle({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      })
  }
  assert.deepEqual(
    observed.map(({ name }) => name),
    ["agent.retrieved", "agent.read"],
  )
  assert.deepEqual(observed[0]?.data, { revision: build.buildRevision })
  assert.doesNotMatch(JSON.stringify(observed), /toolkit|unknown/)
})

test("example verification emits only public run and failure receipts", async (t) => {
  const root = await fixtureRoot(t)
  await mkdir(resolve(root, "content"))
  await mkdir(resolve(root, ".docs-sdk"))
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  const file = resolve(root, "sample.ts")
  const log = resolve(root, ".docs-sdk/event-log")
  const config = resolve(root, "docs.config.ts")
  const configSource = [
    'import { appendFile } from "node:fs/promises"',
    'import { defineExample, defineAccess } from "@docs-sdk-dev/core"',
    "const access = defineAccess({ context: () => false, policies: { reader: (allowed) => allowed } })",
    "const save = (event) => appendFile(" +
      JSON.stringify(log) +
      ', event.name + " " + event.data.example + "\\n")',
    'const examples = [defineExample({id:"demo", markdown:"Demo", source:"sample.ts", verify:{types:true}})]',
    'export default { examples, extensions: [{ id: "receipt", version: "1.0.0", events: {"example.run": save, "example.failed": save} }] }',
  ].join("\n")
  await writeFile(resolve(root, "content/start.md"), "# Start\n")
  await writeFile(config, configSource)
  await writeFile(file, "export default () => 42")
  assert.equal((await verifyExamples(root, ["--allow-execute"])).status, "pass")
  await writeFile(file, "export default () => { const value: number = false; return value }")
  assert.equal((await verifyExamples(root, ["--allow-execute"])).status, "fail")
  assert.equal(
    await readFile(log, "utf8"),
    "example.run demo\nexample.run demo\nexample.failed demo\n",
  )
  await writeFile(
    config,
    configSource.replace(
      "export default { examples,",
      'export default { access, site: { access: access.rule("reader") }, examples,',
    ),
  )
  assert.equal((await verifyExamples(root, ["--allow-execute"])).status, "fail")
  assert.equal(
    await readFile(log, "utf8"),
    "example.run demo\nexample.run demo\nexample.failed demo\n",
  )
})

test("document changes compare retained verified public editions and skip a corrupted baseline", async (t) => {
  const root = await fixtureRoot(t)
  await mkdir(resolve(root, "content/guide"), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export default { publication: { targets: ["semantic"] } }\n',
  )
  const page = resolve(root, "content/guide/start.md")
  const changes: DocumentationEvent<"document.changed">[] = []
  const errors: string[] = []
  const build = async () =>
    buildSnapshot(root, await capture(root), {
      events(event) {
        if (event.name === "document.changed") changes.push(event)
      },
      onEventError(name) {
        errors.push(name)
      },
    })
  await writeFile(page, "# Start\n\nRead the starter guide.\n")
  await build()
  assert.equal(changes.length, 0)
  await writeFile(page, "# Start\n\nRead the edited starter guide.\n")
  const next = await build()
  assert.equal(changes.length, 1)
  assert.deepEqual(changes[0]?.data, {
    change: "modified",
    subject: { document: "document:guide/start", revision: next.buildRevision, context: {} },
  })
  await writeFile(resolve(root, "dist/site/artifacts.json"), "corrupt receipt")
  await writeFile(page, "# Start\n\nA later editorial update.\n")
  const later = await build()
  assert.notEqual(later.buildRevision, next.buildRevision)
  assert.equal(changes.length, 1)
  assert.deepEqual(errors, ["document.changed"])
})

test("feedback requires public visibility both before and after persistence", async () => {
  const channel = createDocumentationEvents("client")
  const observed: DocumentationEvent[] = []
  channel.subscribe((event) => {
    observed.push(event)
  })
  let visible = true
  const feedback = createFeedbackBehavior({
    get events() {
      return { channel, visibility: visible ? "public" : "protected" } as const
    },
    allowed: () => true,
    submit() {
      visible = !visible
    },
  })
  assert.equal(await feedback.send("yes"), true)
  assert.equal(await feedback.send("no"), true)
  await Promise.resolve()
  assert.deepEqual(observed, [])
})
