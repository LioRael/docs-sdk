import { parseContentMarkdown, projectContent } from "@docs-sdk-dev/core/content"
import { patchContent } from "@docs-sdk-dev/core/edit"
import { applyFragment, previewFragment } from "../packages/cli/src/fragment-edit.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { readFile, readlink, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { prepareAuthoringEval, gradeAuthoringEval } from "../scripts/eval-authoring.ts"
import { check } from "../packages/cli/src/check.ts"

type ReviewReply = {
  status: string
  snapshot: string
  sourceRevision: string
  candidateRevision: string
  revision: string
  blocks: { type: string; blockId?: string }[]
  elements: { component: string; offset: number }[]
}

test("authoring task grades the published explanation, reference and source scope without advancing the working baseline", async (t) => {
  const { root, run } = await prepareAuthoringEval()
  t.after(async () => {
    await rm(root, { recursive: true, force: true })
    await rm(root + ".json", { force: true })
  })
  const baseline = await readlink(resolve(root, "dist/site"))
  assert.equal((await gradeAuthoringEval(run)).failures.length, 2)
  assert.equal(await readlink(resolve(root, "dist/site")), baseline)
  const finding = (await check(root)).findings.find(
    (item) => item.contract === "reference-current",
  )!
  const pin = /pin its fact revision ([0-9a-f]{64})/.exec(finding.message)![1]!
  const page = resolve(root, "content/pages/tasks/sign-in.md")
  const reviewed = (await readFile(page, "utf8")).replace(
    /revision: "[0-9a-f]{64}"/,
    'revision: "' + pin + '"',
  )
  await writeFile(page, reviewed)
  assert.equal((await gradeAuthoringEval(run)).failures.length, 1)
  await writeFile(page, reviewed.replace("POST /session", "POST /v2/sessions"))
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  await writeFile(
    resolve(root, "docs.config.ts"),
    'throw new Error("Changed project code executed")',
  )
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned page/)
})

test("shared authoring eval checks the published and embedded views, source ownership and retained content", async (t) => {
  const { root, run } = await prepareAuthoringEval("shared-header")
  t.after(async () => {
    await rm(root, { recursive: true, force: true })
    await rm(root + ".json", { force: true })
  })
  assert.equal((await gradeAuthoringEval(run)).failures.length, 3)
  const path = resolve(root, "content/sources/auth/en.md")
  const original = await readFile(path, "utf8")
  await writeFile(path, "X-Account-Token")
  assert.equal((await gradeAuthoringEval(run)).failures.length, 1)
  await writeFile(path, original)
  const parsed = parseContentMarkdown(original)
  const index = parsed.content.blocks.findIndex((block) => block.type === "table")
  const table = parsed.content.blocks[index]!
  assert.equal(table.type, "table")
  table.rows[1]![0] = [{ type: "text", value: "X-Account-Token" }]
  const range = parsed.ranges[index]!
  const draft = patchContent(
    { format: "markdown", source: original },
    {
      type: "markdown.block",
      expected: original.slice(range.start, range.end),
      start: range.start,
      replacement: projectContent({ schemaVersion: 1, blocks: [table] }).markdown.trimEnd(),
    },
  )
  assert.equal(draft.format, "markdown")
  const request = {
    id: "fragment:authentication",
    context: { locale: "en" },
    file: "content/sources/auth/en.md",
    markdown: draft.source,
  }
  const preview = await previewFragment(root, request)
  await applyFragment(root, {
    ...request,
    expectedSnapshot: preview.snapshot,
    candidateRevision: preview.candidateRevision,
  })
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  await writeFile(resolve(root, "content/sources/auth/zh.md"), "X-Account-Token")
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned fragment/)
})

test("native authoring eval grades a reviewed fallback edit while preserving the rendered guide and adjacent source bytes", async (t) => {
  const { execute } = await import("../packages/cli/src/operations.ts")
  const { root, run, instructions } = await prepareAuthoringEval("endpoint-fallback")
  t.after(async () => {
    await rm(root, { recursive: true, force: true })
    await rm(root + ".json", { force: true })
  })
  const file = "content/sources/help.json"
  const path = resolve(root, file)
  const baseline = await readlink(resolve(root, "dist/site"))
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /requested sentence/)
  const sentence = /exactly “([^”]+)”/.exec(instructions)![1]!
  const input = {
    file,
    blockId: "endpoint",
    path: ["fallbackText"],
    replacement: JSON.stringify(sentence),
  }
  const preview = await execute(root, { operation: "block.preview", input }, ["read"], false)
  assert.equal(preview.status, "ok")
  const { snapshot, candidateRevision } = preview.result as {
    snapshot: string
    candidateRevision: string
  }
  const applied = await execute(
    root,
    {
      operation: "block.apply",
      input: { ...input, expectedSnapshot: snapshot, candidateRevision },
    },
    ["read", "write"],
    false,
  )
  assert.equal(applied.status, "ok")
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  const updated = await readFile(path, "utf8")
  await writeFile(path, updated.replace('"schemaVersion": 1', '"schemaVersion":  1'))
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /original bytes/)
  await writeFile(path, updated.replace('"default": ""', '"default": "Changed label"'))
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /published English guide/)
  await rm(path)
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /Missing assigned source/)
  await writeFile(path, updated)
  await writeFile(resolve(root, "docs.config.ts"), 'throw new Error("Modified project executed")')
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned native document/)
  assert.equal(await readlink(resolve(root, "dist/site")), baseline)
})

test("an MCP author can recover a stale review handoff without losing a concurrent edit", async (t) => {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const task = await prepareAuthoringEval("stale-review")
  t.after(async () => {
    await rm(task.root, { recursive: true, force: true })
    await rm(task.root + ".json", { force: true })
  })
  assert.ok("handoff" in task && task.handoff)
  const { expectedSnapshot, candidateRevision, ...input } = task.handoff.input
  const path = resolve(task.root, input.file)
  const before = await readFile(path, "utf8")
  const client = new Client({ name: "review-handoff", version: "1" })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        resolve("packages/cli/dist/cli.js"),
        "mcp",
        "--advanced",
        "--allow",
        "read,write",
        "--no-project-code",
        "--root",
        task.root,
      ],
    }),
  )
  t.after(() => client.close())
  const { tools } = await client.listTools()
  const apply = tools.find((tool) => tool.name === task.handoff!.operation.replace(".", "_"))
  const preview = tools.find((tool) => tool.name === "block_preview")
  assert.ok(apply && preview)
  const rejected = await client.callTool({ name: apply.name, arguments: task.handoff.input })
  assert.equal(rejected.isError, true)
  assert.match(JSON.stringify(rejected.content), /DOCS_WRITE_CONFLICT/)
  assert.equal(await readFile(path, "utf8"), before)
  assert.equal((await gradeAuthoringEval(task.run)).pass, false)
  const reviewed = (await client.callTool({ name: preview.name, arguments: input }))
    .structuredContent as { snapshot: string; candidateRevision: string }
  assert.ok(reviewed)
  assert.notEqual(reviewed.snapshot, expectedSnapshot)
  assert.notEqual(reviewed.candidateRevision, candidateRevision)
  const request = {
    name: apply.name,
    arguments: {
      ...input,
      expectedSnapshot: reviewed.snapshot,
      candidateRevision: reviewed.candidateRevision,
    },
  }
  assert.equal(
    ((await client.callTool(request)).structuredContent as { status: string }).status,
    "applied",
  )
  assert.equal(
    ((await client.callTool(request)).structuredContent as { status: string }).status,
    "already_current",
  )
  assert.deepEqual(await gradeAuthoringEval(task.run), { pass: true, failures: [] })
  const updated = JSON.parse(await readFile(path, "utf8")) as { blocks: { blockId: string }[] }
  updated.blocks = updated.blocks.filter((block: { blockId: string }) => block.blockId !== "expiry")
  await writeFile(path, JSON.stringify(updated, null, 2) + "\n")
  assert.match((await gradeAuthoringEval(task.run)).failures.join(" "), /published English guide/)
})

test("native v2 authoring eval grades a CLI migration and an edit by the new block ID", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { root, run, instructions } = await prepareAuthoringEval("native-v2-upgrade")
  t.after(async () => {
    await rm(root, { recursive: true, force: true })
    await rm(root + ".json", { force: true })
  })
  const file = "content/sources/help.json",
    path = resolve(root, file)
  const baseline = await readlink(resolve(root, "dist/site"))
  const cli = (command: string, action: string, input: object) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          resolve("packages/cli/dist/cli.js"),
          command,
          action,
          JSON.stringify(input),
          "--root",
          root,
          "--no-project-code",
        ],
        { encoding: "utf8" },
      ),
    ) as ReviewReply
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /native JSON v2 upgrade/)
  const review = cli("content-upgrade", "preview", { file })
  assert.equal(
    cli("content-upgrade", "apply", {
      file,
      expectedSourceRevision: review.sourceRevision,
      candidateRevision: review.candidateRevision,
    }).status,
    "applied",
  )
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /requested sentence/)
  const listing = cli("block", "inspect", { file }) as {
    blocks: { type: string; blockId?: string }[]
  }
  const endpoint = listing.blocks.find((block) => block.type === "custom")
  assert.ok(endpoint?.blockId)
  const sentence = /exactly “([^”]+)”/.exec(instructions)![1]!
  const edit = {
    file,
    blockId: endpoint.blockId,
    path: ["fallbackText"],
    replacement: JSON.stringify(sentence),
  }
  const checked = cli("block", "preview", edit)
  assert.equal(
    cli("block", "apply", {
      ...edit,
      expectedSnapshot: checked.snapshot,
      candidateRevision: checked.candidateRevision,
    }).status,
    "applied",
  )
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  const valid = await readFile(path, "utf8")
  await writeFile(path, valid.replace("1e2", "100"))
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /original bytes/)
  await writeFile(path, valid)
  await writeFile(resolve(root, "docs.config.ts"), 'throw new Error("Modified project executed")')
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned native document/)
  assert.equal(await readlink(resolve(root, "dist/site")), baseline)
})

test("navigation task grades the published route order and preserved folder labels", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { root, run } = await prepareAuthoringEval("navigation-order")
  t.after(async () => {
    await rm(root, { recursive: true, force: true })
    await rm(root + ".json", { force: true })
  })
  const baseline = await readlink(resolve(root, "dist/site"))
  const file = "content/pages/account/_meta.json"
  const path = resolve(root, file)
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /route|order/)
  const request = { file, pages: ["overview", "recovery", "sessions", "tokens"] }
  const nav = (action: string, input: object) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [
          resolve("packages/cli/dist/cli.js"),
          "nav",
          action,
          JSON.stringify(input),
          "--root",
          root,
          "--no-project-code",
        ],
        { encoding: "utf8" },
      ),
    ) as ReviewReply
  const review = nav("preview", request)
  assert.equal(
    nav("apply", {
      ...request,
      expectedSnapshot: review.snapshot,
      candidateRevision: review.candidateRevision,
    }).status,
    "applied",
  )
  for (const flags of [["--against", "dist/site"], []]) {
    const impact = JSON.parse(
      execFileSync(
        process.execPath,
        [resolve("packages/cli/dist/cli.js"), "impact", "--root", root, ...flags],
        { encoding: "utf8" },
      ),
    ) as { mode: string; navigation: boolean; recommendation: string; removedRoutes: string[] }
    assert.equal(impact.mode, "semantic")
    assert.equal(impact.navigation, true)
    assert.equal(impact.recommendation, "rebuild-all")
    assert.deepEqual(impact.removedRoutes, [])
  }
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  const valid = await readFile(path, "utf8")
  await writeFile(path, JSON.stringify({ pages: request.pages }))
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /localized/)
  await writeFile(path, "{")
  assert.equal((await gradeAuthoringEval(run)).pass, false)
  await writeFile(path, valid)
  await writeFile(resolve(root, "content/pages/account/overview.md"), "# Rewritten")
  assert.match(
    (await gradeAuthoringEval(run)).failures.join(" "),
    /outside the assigned navigation/,
  )
  assert.equal(await readlink(resolve(root, "dist/site")), baseline)
})

test("MDX authoring grades an exact property edit and the published HTML and Markdown", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { root, run } = await prepareAuthoringEval("mdx-property")
  t.after(async () => {
    await rm(root, { recursive: true, force: true })
    await rm(root + ".json", { force: true })
  })
  const baseline = await readlink(resolve(root, "dist/site"))
  const file = "content/pages/tasks/maintenance.mdx",
    path = resolve(root, file)
  assert.equal((await gradeAuthoringEval(run)).failures.length, 2)
  const cli = (...args: string[]) =>
    JSON.parse(
      execFileSync(
        process.execPath,
        [resolve("packages/cli/dist/cli.js"), ...args, "--no-project-code", "--root", root],
        { encoding: "utf8" },
      ),
    ) as ReviewReply
  const inspected = cli("mdx", file)
  const { offset } = inspected.elements.find(
    (element: { component: string }) => element.component === "Callout",
  )!
  const edit = {
    type: "mdx.attribute",
    component: "Callout",
    offset,
    name: "title",
    expected: "Maintenance window",
    value: "Scheduled maintenance",
  }
  const preview = cli("mdx", file, JSON.stringify(edit), inspected.revision)
  const request = {
    file,
    edit,
    expectedRevision: inspected.revision,
    candidateRevision: preview.candidateRevision,
  }
  assert.equal(cli("mdx-apply", JSON.stringify(request)).status, "applied")
  assert.deepEqual(await gradeAuthoringEval(run), { pass: true, failures: [] })
  const correct = await readFile(path, "utf8")
  await writeFile(path, correct.replaceAll("\r\n", "\n"))
  assert.deepEqual((await gradeAuthoringEval(run)).failures, [
    "Replace the Callout title and preserve the surrounding MDX source bytes.",
  ])
  await writeFile(
    path,
    correct.replace('description: "Service', 'slug: relocated\r\ndescription: "Service'),
  )
  assert.match((await gradeAuthoringEval(run)).failures.join(" "), /both Markdown and HTML/)
  await writeFile(path, correct)
  await writeFile(resolve(root, "package.json"), '{"type":"module","name":"edited"}')
  assert.match((await gradeAuthoringEval(run)).failures[0]!, /outside the assigned page/)
  assert.equal(await readlink(resolve(root, "dist/site")), baseline)
})
