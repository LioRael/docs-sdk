import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test, { type TestContext } from "node:test"
import { createDocumentationEvents, type DocumentationEvent } from "@docs-sdk-dev/core/events"
import { createFeedbackBehavior } from "@docs-sdk-dev/web/feedback"
import { documentationReading } from "@docs-sdk-dev/web/reading"
import { createSearchStore } from "@docs-sdk-dev/web/search-behavior"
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
