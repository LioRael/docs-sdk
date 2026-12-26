import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import {
  auditReferenceCoverage,
  createDocumentationEvents,
  executeOperation,
  type RetrievalDataset,
} from "@docs-sdk-dev/core"
import { createDocumentationInsights } from "@docs-sdk-dev/core/insights"
import { documentKey, type Manifest } from "@docs-sdk-dev/reader"
import { createFeedbackBehavior } from "@docs-sdk-dev/web/feedback"
import { runAutopilot } from "../packages/cli/src/autopilot.ts"
import { insightOperations } from "../packages/cli/src/operations-insights.ts"

const revision = "public-build"
const visible = { visibility: "public" } as const
const hidden = { visibility: "protected" } as const
const document = "document:guide/start"
const target = document + "@locale=en"
const subject = { document, revision, context: { locale: "en", account: "private" } }
const dataset: RetrievalDataset = {
  schemaVersion: 1,
  k: 2,
  questions: [
    {
      id: "restore",
      question: "How do I restore a backup?",
      expect: { section: "section:guide/start#restore" },
    },
  ],
}
const manifest: Manifest = {
  schemaVersion: 1,
  buildRevision: revision,
  documents: ["en", "fr"].map((locale) => {
    const identity = { scope: "guide", id: "start", dimensions: { locale } }
    return {
      identity,
      key: documentKey(identity),
      route: "/" + locale + "/start/",
      title: "Start",
      mode: "markdown",
      markdown: "content/" + locale + "/start.md",
      provenance: [],
      sections: [{ id: "restore", markdown: "content/restore.md", provenance: [] }],
    }
  }),
}

test("insights discard protected events, host data, arbitrary text and unrecognized targets", async () => {
  const channel = createDocumentationEvents("client")
  const insights = createDocumentationInsights(manifest, dataset)
  await channel.emit("search.query", {}, visible)
  assert.deepEqual(insights.snapshot().counts, [])
  const stop = channel.subscribe(insights.observe)
  await channel.emit("document.read", { subject }, hidden)
  await channel.emit("document.read", { subject: { ...subject, revision: "old" } }, visible)
  await channel.emit("document.read", { subject: { ...subject, document: "private" } }, visible)
  await channel.emit("document.read", { subject: { document, revision } }, visible)
  const build = createDocumentationEvents("build")
  build.subscribe(insights.observe)
  await build.emit("example.failed", { example: "private", subject }, { visibility: "host" })
  insights.miss("restore", hidden)
  insights.feedback(subject, false, hidden)
  insights.miss("private query", visible)
  insights.feedback(subject, false, { ...visible, signal: AbortSignal.abort() })
  assert.deepEqual(insights.snapshot().counts, [])
  await channel.emit("document.read", { subject }, visible)
  await channel.emit(
    "document.read",
    {
      subject: { document: manifest.documents[0]!.key, revision },
    },
    visible,
  )
  await channel.emit("example.failed", { example: "private", subject }, visible)
  await channel.emit("search.miss", {}, visible)
  stop()
  await channel.emit("search.miss", {}, visible)
  const agent = createDocumentationEvents("server")
  agent.subscribe(insights.observe)
  await agent.emit("agent.read", { subject }, visible)
  await agent.emit("agent.task-feedback", { outcome: "failed" }, visible)
  assert.deepEqual(insights.snapshot().counts, [
    { metric: "agent.failed", count: 1 },
    { metric: "agent.read", target, count: 1 },
    { metric: "document.read", target, count: 2 },
    { metric: "example.failed", target, count: 1 },
    { metric: "search.miss", count: 1 },
  ])
  assert.doesNotMatch(JSON.stringify(insights.report()), /account|private|backup/)
})

test("reviewed questions, submitted votes and verified coverage produce actionable tasks", async () => {
  const channel = createDocumentationEvents("client")
  const insights = createDocumentationInsights(manifest, { ...dataset, apis: ["api:rotate"] })
  channel.subscribe(insights.observe)
  const behavior = createFeedbackBehavior({
    allowed: (value) => value === "yes" || value === "no",
    events: { channel, ...visible, subject: () => subject },
    submit: (value) => insights.feedback(subject, value === "yes", visible),
  })
  assert.equal(await behavior.send("private"), false)
  assert.equal(await behavior.send("no"), true)
  const coverage = await auditReferenceCoverage(
    {
      resolve: () => ({
        status: "exact",
        value: {
          context: {},
          revision,
          variantId: "api:rotate",
          data: {},
          provenance: [],
        },
      }),
    },
    ["api:rotate"],
    [],
  )
  insights.miss("restore", visible)
  insights.miss("restore", visible)
  insights.apiUsed("api:rotate", visible)
  insights.apiUsed("api:private", visible)
  const report = insights.report({
    coverage,
    derivations: [
      {
        status: "stale",
        target: { document, context: { locale: "en" }, variantId: target, domain: "authored" },
      },
    ],
  })
  assert.deepEqual(
    report.tasks.map((task) => [task.action, task.target, task.count]),
    [
      ["review-search", "restore", 2],
      ["document-api", "api:rotate", 1],
      ["review-document", target, 1],
      ["review-edition", target, 1],
    ],
  )
  assert.equal(report.counts.filter((row) => row.metric === "feedback.submitted").length, 1)
  assert.deepEqual(report.dataset.questions, dataset.questions)
  assert.throws(() => insights.report({ evaluation: { questions: [], buildRevision: "old" } }))
})

test("failed guide steps and agent questions must identify approved public entries", () => {
  const counters = createDocumentationInsights(manifest, dataset)
  const step = { ...subject, section: "restore" }
  counters.agentQuestion("private prompt", visible)
  counters.agentQuestion("restore", hidden)
  counters.stepFailed({ ...step, section: "private step" }, visible)
  counters.stepFailed(step, hidden)
  assert.deepEqual(counters.snapshot().counts, [])
  counters.stepFailed(step, visible)
  counters.agentQuestion("restore", visible)
  const receiver = createDocumentationInsights(manifest, dataset)
  receiver.merge(counters.drain())
  assert.deepEqual(receiver.report().tasks, [
    {
      action: "reproduce-step",
      reason: "guide.step-failed",
      target: "section:guide/start#restore@locale=en",
      count: 1,
    },
  ])
  assert.deepEqual(receiver.snapshot().counts[0], {
    metric: "agent.question",
    target: "restore",
    count: 1,
  })
  assert.deepEqual(receiver.report().dataset.questions, [])
})

test("a rejected snapshot is atomic, and batches from other releases are rejected", () => {
  const receiver = createDocumentationInsights(manifest, dataset)
  receiver.miss("restore", visible)
  const batch = receiver.drain()
  assert.deepEqual(receiver.snapshot().counts, [])
  receiver.merge(batch)
  assert.throws(() => receiver.merge({ ...batch, buildRevision: "wrong" }))
  for (const invalid of [
    { metric: "agent.failed", target, count: 1 },
    { metric: "question.miss", target: "unknown", count: 1 },
    { metric: "document.read", target: "document:private/file", count: 1 },
    { metric: "search.query", count: -1 },
    { metric: "question.miss", target: "restore", count: Number.MAX_SAFE_INTEGER },
  ] as const)
    assert.throws(() => receiver.merge({ ...batch, counts: [...batch.counts, invalid] }))
  assert.deepEqual(receiver.snapshot(), batch)
})

test("the read-only operation evaluates the pinned build and keeps independent expectations", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-insights-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const directory = join(root, "dist/site")
  const digest = (text: string) => createHash("sha256").update(text).digest("hex")
  const index = JSON.stringify({ schemaVersion: 1, entries: [] })
  await mkdir(directory, { recursive: true })
  await writeFile(join(directory, "search.json"), index)
  await writeFile(
    join(directory, "manifest.json"),
    JSON.stringify({
      ...manifest,
      search: { path: "search.json", entries: 0, revision: digest(index) },
    }),
  )
  const run = (input: unknown) =>
    executeOperation(
      insightOperations,
      { operation: "docs.insights", input },
      { host: { root }, allow: ["read"], allowProjectCode: false, digest },
    )
  const snapshot = createDocumentationInsights(manifest).snapshot()
  const result = await run({ snapshot, dataset })
  assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
  assert.deepEqual(result.result, {
    ...snapshot,
    indexRevision: digest(index),
    dataset,
    tasks: [{ action: "repair-retrieval", target: "restore", count: 1, reason: "retrieval-miss" }],
  })
  assert.equal((await run({ snapshot: { ...snapshot, query: "private" } })).status, "invalid")
  const stale = await run({ snapshot: { ...snapshot, buildRevision: "previous" } })
  assert.equal(stale.diagnostics[0]?.code, "DOCS_BUILD_REVISION")

  await mkdir(join(root, "content/guide"), { recursive: true })
  await writeFile(join(root, "content/guide/start.md"), "# Start")
  await writeFile(join(root, "events.json"), JSON.stringify({ snapshot, dataset }))
  const review = await runAutopilot(root, { insights: "events.json" })
  assert.deepEqual(review.feedback?.dataset, dataset)
  assert.equal(review.feedback?.buildRevision, revision)
  assert.ok(
    review.findings.some(
      (item) =>
        item.kind === "feedback" && item.target === "restore" && item.code === "retrieval-miss",
    ),
  )
  await writeFile(
    join(root, "events.json"),
    JSON.stringify({ snapshot: { ...snapshot, buildRevision: "old" }, dataset }),
  )
  await assert.rejects(runAutopilot(root, { insights: "events.json" }), /revision/)
})

test("the self-hosted receiver applies the host policy and only merges bounded aggregates", async () => {
  const { createInsightReceiver } = await import("../examples/insights/src/receiver.ts")
  const receiver = createInsightReceiver(manifest, dataset, async (req) =>
    req.headers.has("x-test"),
  )
  const post = async (input: unknown, allowed = true) => {
    const headers = new Headers({ "content-type": "application/json" })
    if (allowed) headers.set("x-test", "ok")
    const request = new Request("https://host.example/insights", {
      method: "POST",
      headers,
      body: JSON.stringify(input),
    })
    const result = await receiver.receive(request)
    assert.equal(result.headers.get("cache-control"), "no-store")
    return result.status
  }
  const sender = createDocumentationInsights(manifest, dataset)
  sender.miss("restore", visible)
  const batch = sender.drain()
  assert.equal(await post(batch, false), 403)
  assert.equal(await post({ ...batch, message: "a".repeat(17000) }), 413)
  assert.equal(await post({ ...batch, query: "private" }), 400)
  assert.equal(
    await post({ ...batch, counts: [{ metric: "search.miss", count: 1, query: "private" }] }),
    400,
  )
  assert.equal(
    await post({
      ...batch,
      counts: [{ metric: "document.read", count: 1, target: "document:private/file" }],
    }),
    400,
  )
  assert.equal(await post(batch), 204)
  assert.deepEqual(receiver.drain(), batch)
})
