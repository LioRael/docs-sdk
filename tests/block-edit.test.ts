import { spawnSync } from "node:child_process"
import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { sourceReview } from "@docs-sdk-dev/node/internal/authoring"
import { applyBlock, previewBlock } from "../packages/cli/src/block-edit.ts"

type BlockReply = {
  status?: string
  diagnostics: { code: string }[]
  blocks: {
    type: string
    blockId?: string
    blockIndex: number
    start: number
    end: number
    path: (string | number)[]
  }[]
  sourceRevision: string
  nextOffset?: number
  text: string
  start: number
  end: number
  nextCursor?: string
  before: string
  snapshot: string
  candidateRevision: string
}

test("native help block review preserves other bytes and rejects stale or unreviewed writes", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-block-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const file = "content/help.json"
  const path = join(root, file)
  const original = (
    await readFile("examples/content/content/sources/help.json", "utf8")
  ).replaceAll("\n", "\r\n")
  await writeFile(path, original)
  const edit = {
    file,
    blockId: "endpoint",
    replacement: '{"blockId":"endpoint","type":"markdown","value":"Use a 🔑."}',
  }
  const preview = await previewBlock(root, edit)
  assert.equal(await readFile(path, "utf8"), original)
  const request = {
    ...edit,
    expectedSnapshot: preview.snapshot,
    candidateRevision: preview.candidateRevision,
  }
  await assert.rejects(
    applyBlock(root, { ...request, replacement: edit.replacement.replace("🔑", "key") }),
    { code: "DOCS_WRITE_CONFLICT" },
  )
  await writeFile(join(root, "content/other.md"), "changed")
  await assert.rejects(applyBlock(root, request), { code: "DOCS_PLAN_STALE" })
  request.expectedSnapshot = (await previewBlock(root, edit)).snapshot
  assert.equal((await applyBlock(root, request)).status, "applied")
  assert.equal((await applyBlock(root, request)).status, "already_current")
  assert.equal(await readFile(path, "utf8"), original.replace(preview.before, edit.replacement))
  const leaf = { file, blockId: "endpoint", path: ["value"], replacement: '"Use the new key."' }
  const nested = await previewBlock(root, leaf)
  assert.equal(nested.before, '"Use a 🔑."')
  await applyBlock(root, {
    ...leaf,
    expectedSnapshot: nested.snapshot,
    candidateRevision: nested.candidateRevision,
  })
  assert.equal(
    await readFile(path, "utf8"),
    original.replace(preview.before, edit.replacement.replace(nested.before, leaf.replacement)),
  )
  await assert.rejects(previewBlock(root, { ...edit, replacement: " " + edit.replacement }), {
    code: "DOCS_EDIT_INVALID",
  })
})

test("the help host commits reviewed migration bytes through the write operation and detects competing drafts", async (t) => {
  const { reviewHelpUpgrade } = await import("../examples/content/src/help.ts")
  const { execute } = await import("../packages/cli/src/operations.ts")
  const { digest } = await import("../packages/node/src/project.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-native-commit-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = "content/help.json"
  const path = join(root, file)
  await mkdir(join(root, "content"))
  const original = await readFile("examples/content/content/sources/help.json", "utf8")
  await writeFile(path, original)
  const { upgradeContentJsonDocument } = await import("@docs-sdk-dev/core/content-json")
  const candidate = upgradeContentJsonDocument(reviewHelpUpgrade(original).source, file).source
  const input = {
    file,
    candidate,
    expectedSourceRevision: digest(original),
    candidateRevision: digest(candidate),
  }
  const run = (values = input) =>
    execute(root, { operation: "content.replace", input: values }, ["write"], false)
  assert.equal(
    (await execute(root, { operation: "content.replace", input }, ["read"], false)).status,
    "denied",
  )
  assert.equal(
    (await run({ ...input, candidate: candidate + " " })).diagnostics[0]?.code,
    "DOCS_WRITE_CONFLICT",
  )
  const invalid = '{"schemaVersion":1,"blocks":false}'
  assert.equal(
    (await run({ ...input, candidate: invalid, candidateRevision: digest(invalid) })).diagnostics[0]
      ?.code,
    "DOCS_CONTENT_JSON",
  )
  const alternative = original + "\n"
  const competing = { ...input, candidate: alternative, candidateRevision: digest(alternative) }
  const results = await Promise.all([run(), run(competing)])
  assert.equal(results.filter((result) => result.status === "ok").length, 1)
  const winner = results[0]!.status === "ok" ? input : competing
  const loser = winner === input ? competing : input
  assert.equal((await run(loser)).diagnostics[0]?.code, "DOCS_WRITE_CONFLICT")
  assert.deepEqual((await run(winner)).result, { status: "already_current", sourceApplied: false })
  assert.equal(await readFile(path, "utf8"), winner.candidate)
  if (winner === competing) {
    assert.deepEqual(
      (await run({ ...input, expectedSourceRevision: winner.candidateRevision })).result,
      { status: "applied", sourceApplied: true },
    )
  }
  assert.equal(await readFile(path, "utf8"), candidate)
})

test("the built CLI reads a large reviewed document from stdin and retains operation permissions", async (t) => {
  const { digest } = await import("../packages/node/src/project.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-native-stdin-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const file = "content/article.json",
    original = '{"schemaVersion":1,"blocks":[]}'
  const candidate = JSON.stringify({
    schemaVersion: 1,
    blocks: [{ type: "markdown", value: "多年生植物🌿".repeat(20000) }],
  })
  await writeFile(join(root, file), original)
  const input = JSON.stringify({
    file,
    candidate,
    expectedSourceRevision: digest(original),
    candidateRevision: digest(candidate),
  })
  const call = (input: string, allow: string) =>
    spawnSync(
      process.execPath,
      [
        "packages/cli/dist/cli.js",
        "op",
        "content.replace",
        "-",
        "--allow",
        allow,
        "--no-project-code",
        "--root",
        root,
      ],
      { input, encoding: "utf8" },
    )
  assert.equal(JSON.parse(call(input, "read").stdout).status, "denied")
  assert.equal(JSON.parse(call("{", "write").stderr).diagnostics[0].code, "DOCS_COMMAND_FAILED")
  assert.equal(await readFile(join(root, file), "utf8"), original)
  const applied = call(input, "write")
  assert.equal(applied.status, 0, applied.stderr)
  assert.equal(JSON.parse(applied.stdout).result.status, "applied")
  assert.equal(await readFile(join(root, file), "utf8"), candidate)
})

test("a native v2 upgrade crosses CLI review and MCP apply while preserving the authored bytes", async (t) => {
  const { createMcpServer } = await import("../packages/cli/src/mcp.ts")
  const { digest } = await import("../packages/node/src/project.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-native-upgrade-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  await writeFile(
    join(root, "docs.config.ts"),
    'throw new Error("Project code must stay unloaded")',
  )
  const file = "content/handbook.json",
    path = join(root, file)
  const original =
    '{\r\n  "post": {"title":"Garden 🌿","order":1e2},\r\n  "schemaVersion": 1.0,\r\n  "blocks": [\r\n' +
    '    {"type":"markdown","value":"Use the shared gate."},\r\n    {"blockId":"block-1","type":"markdown","value":"Bring a key."}\r\n  ]\r\n}\r\n'
  const candidate = original
    .replace('"schemaVersion": 1.0', '"schemaVersion": 2')
    .replace('{"type":"markdown"', '{"blockId":"block-2","type":"markdown"')
  await writeFile(path, original)
  const preview = (includeCandidate: boolean) => {
    const result = spawnSync(
      process.execPath,
      [
        "packages/cli/dist/cli.js",
        "content-upgrade",
        "preview",
        JSON.stringify({ file, includeCandidate }),
        "--root",
        root,
        "--no-project-code",
      ],
      { encoding: "utf8" },
    )
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout) as unknown
  }
  const expected = {
    file,
    sourceVersion: 1,
    candidateVersion: 2,
    sourceRevision: digest(original),
    candidateRevision: digest(candidate),
    review: sourceReview(file, original, candidate).review,
    blocks: 2,
  }
  assert.deepEqual(preview(false), expected)
  assert.deepEqual(preview(true), { ...expected, candidate })
  assert.equal(await readFile(path, "utf8"), original)

  const request = {
    file,
    expectedSourceRevision: expected.sourceRevision,
    candidateRevision: expected.candidateRevision,
  }
  async function mcp(allow: ("read" | "write")[], input = request) {
    const server = createMcpServer({ advanced: true, root, allow, allowProjectCode: false })
    await server.handle({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18" },
    })
    const reply = (await server.handle({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "content_upgrade_apply", arguments: input },
    })) as { result: { content: { text: string }[] } }
    return JSON.parse(reply.result.content[0]!.text) as {
      status?: string
      diagnostics: { code: string }[]
    }
  }
  assert.equal((await mcp(["read"])).status, "denied")
  assert.equal(
    (await mcp(["write"], { ...request, candidateRevision: digest(original) })).diagnostics[0].code,
    "DOCS_WRITE_CONFLICT",
  )
  await writeFile(path, original.replace("Garden", "Orchard"))
  assert.equal((await mcp(["write"])).diagnostics[0].code, "DOCS_PLAN_STALE")
  await writeFile(path, original)
  assert.deepEqual(await mcp(["write"]), { status: "applied", sourceApplied: true })
  assert.deepEqual(await mcp(["write"]), { status: "already_current", sourceApplied: false })
  assert.equal(await readFile(path, "utf8"), candidate)
  assert.deepEqual(preview(false), {
    ...expected,
    sourceVersion: 2,
    sourceRevision: expected.candidateRevision,
    review: sourceReview(file, candidate, candidate).review,
  })
})

test("a CLI consumer discovers a nested block, pins its position and edits only the selected source bytes", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-nested-block-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content"))
  const file = "content/visitor.json"
  const call = (command: string, input: unknown) => {
    const result = spawnSync(
      process.execPath,
      [
        "packages/cli/dist/cli.js",
        "block",
        command,
        JSON.stringify(input),
        "--root",
        root,
        "--no-project-code",
      ],
      { encoding: "utf8" },
    )
    return JSON.parse(result.status === 0 ? result.stdout : result.stderr) as BlockReply
  }
  const source = JSON.stringify(
    {
      schemaVersion: 1,
      blocks: [
        {
          type: "slot",
          name: "notice",
          fallback: [
            {
              type: "include",
              target: "fragment:elsewhere",
              overrides: {
                notice: [
                  {
                    type: "blockquote",
                    blocks: [
                      {
                        type: "list",
                        ordered: false,
                        items: [
                          {
                            blocks: [
                              {
                                type: "paragraph",
                                children: [{ type: "text", value: "Orchard 🌳" }],
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        },
        {
          blockId: "card",
          type: "custom",
          name: "card",
          attrs: { type: "paragraph", children: [], caption: "a".repeat(8190) + "🌳 garden" },
        },
      ],
    },
    null,
    2,
  ).replaceAll("\n", "\r\n")
  const path = join(root, file)
  await writeFile(path, source)
  const first = call("inspect", { file, limit: 3 })
  assert.deepEqual(
    first.blocks.map((b: { type: string }) => b.type),
    ["slot", "include", "blockquote"],
  )
  const { createMcpServer } = await import("../packages/cli/src/mcp.ts")
  const server = createMcpServer({ advanced: true, root, allow: ["read"], allowProjectCode: false })
  await server.handle({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-06-18" },
  })
  const rpc = (await server.handle({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "block_inspect", arguments: { file, limit: 3 } },
  })) as { result: { structuredContent: unknown } }
  assert.deepEqual(rpc.result.structuredContent, first)
  const pin = first.sourceRevision
  const second = call("inspect", { file, offset: first.nextOffset, expectedSourceRevision: pin })
  assert.deepEqual(
    second.blocks.map((b: { type: string }) => b.type),
    ["list", "paragraph", "custom"],
  )
  assert.equal(second.blocks[2].blockId, "card")
  const property = { file, blockId: "card", path: ["attrs"], maxBytes: 9 }
  const raw = call("read", property)
  assert.equal(raw.text, source.slice(raw.start, raw.start + 9))
  assert.equal(JSON.parse(source.slice(raw.start, raw.end)).type, "paragraph")
  assert.equal(
    call("read", { ...property, path: ["name"], cursor: raw.nextCursor }).diagnostics[0].code,
    "DOCS_READ_CURSOR",
  )
  const long = { file, blockId: "card", path: ["attrs", "caption"] }
  const head = call("read", long)
  assert.equal(Buffer.byteLength(head.text), 8191)
  const tail = call("read", { ...long, cursor: head.nextCursor })
  assert.equal(tail.nextCursor, undefined)
  assert.equal(head.text + tail.text, source.slice(head.start, head.end))
  await writeFile(path, source + "\n")
  assert.equal(
    call("read", { ...long, cursor: head.nextCursor }).diagnostics[0].code,
    "DOCS_READ_CURSOR",
  )
  await writeFile(path, source)
  const target = second.blocks[1]
  assert.equal(JSON.parse(source.slice(target.start, target.end)).children[0].value, "Orchard 🌳")
  const edit = {
    file,
    blockIndex: target.blockIndex,
    path: [...target.path, "children", 0, "value"],
    replacement: '"Garden"',
  }
  assert.equal(call("preview", edit).diagnostics[0].code, "DOCS_OPERATION_INPUT")
  const pinned = { ...edit, expectedSourceRevision: pin }
  const review = call("preview", pinned)
  assert.equal(review.before, '"Orchard 🌳"')
  const apply = {
    ...pinned,
    expectedSnapshot: review.snapshot,
    candidateRevision: review.candidateRevision,
  }
  await writeFile(path, " " + source)
  assert.equal(
    call("inspect", { file, offset: 3, expectedSourceRevision: pin }).diagnostics[0].code,
    "DOCS_PLAN_STALE",
  )
  assert.equal(call("apply", apply).diagnostics[0].code, "DOCS_PLAN_STALE")
  await writeFile(path, source)
  assert.equal(call("apply", apply).status, "applied")
  assert.equal(call("apply", apply).status, "already_current")
  assert.equal(await readFile(path, "utf8"), source.replace('"Orchard 🌳"', '"Garden"'))
})

test("CLI and MCP review and commit an embedded Markdown command at a pinned source revision", async (t) => {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-md-edit-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = "content/pages/guide/gates.md"
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  const original = [
    "---",
    "title: 'Gate 🔑'",
    "---",
    "",
    "2. Open the gate.",
    "",
    "   > Run:",
    "   >",
    "   > ```sh",
    "   > gate open 🔑",
    "   > ```",
    "",
    "3. Keep  spacing.",
    "",
  ].join("\r\n")
  await writeFile(join(root, file), original)
  const cli = join(process.cwd(), "packages/cli/dist/cli.js")
  const inspect = spawnSync(
    process.execPath,
    [
      cli,
      "block",
      "inspect",
      JSON.stringify({ file, limit: 2 }),
      "--root",
      root,
      "--no-project-code",
    ],
    { encoding: "utf8" },
  )
  assert.equal(inspect.status, 0, inspect.stderr)
  const first = JSON.parse(inspect.stdout) as {
    blocks: { type: string }[]
    nextOffset: number
    sourceRevision: string
  }
  assert.deepEqual(
    first.blocks.map((block: { type: string }) => block.type),
    ["list", "paragraph"],
  )
  const client = new Client({ name: "markdown-editor", version: "1" })
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        cli,
        "mcp",
        "--advanced",
        "--allow",
        "read,write",
        "--no-project-code",
        "--root",
        root,
      ],
    }),
  )
  t.after(() => client.close())
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args })
    return {
      isError: result.isError,
      data: result.structuredContent as Record<string, unknown> | undefined,
    }
  }
  const page = await call("block_inspect", {
    file,
    offset: first.nextOffset,
    expectedSourceRevision: first.sourceRevision,
  })
  assert.ok(!page.isError)
  const blocks = page.data!.blocks as {
    type: string
    blockIndex: number
    start: number
    end: number
    path: number[]
  }[]
  const command = blocks.find((block) => block.type === "code")!
  const selector = {
    file,
    blockIndex: command.blockIndex,
    path: command.path,
    expectedSourceRevision: first.sourceRevision,
  }
  let before = ""
  let cursor: unknown
  do {
    const chunk = await call("block_read", {
      ...selector,
      maxBytes: 4,
      ...(cursor ? { cursor } : {}),
    })
    assert.ok(!chunk.isError)
    const result = chunk.data!
    assert.equal(result.start, command.start)
    assert.equal(result.end, command.end)
    const text = String(result.text)
    assert.ok(Buffer.byteLength(text) <= 4 && text.length > 0)
    before += text
    cursor = result.nextCursor
  } while (cursor)
  assert.equal(before, original.slice(command.start, command.end))
  assert.equal(before, "```sh\r\n   > gate open 🔑\r\n   > ```")
  const request = {
    file,
    blockIndex: command.blockIndex,
    path: command.path,
    expectedSourceRevision: first.sourceRevision,
    replacement: before.replace("gate open", "gate status"),
  }
  assert.ok(
    (await call("block_preview", { ...request, replacement: "Outside.\r\n\r\nNew paragraph." }))
      .isError,
  )
  const preview = await call("block_preview", request)
  assert.ok(!preview.isError)
  assert.equal(preview.data!.before, before)
  assert.equal(await readFile(join(root, file), "utf8"), original)
  const apply = {
    ...request,
    expectedSnapshot: preview.data!.snapshot,
    candidateRevision: preview.data!.candidateRevision,
  }
  await writeFile(join(root, file), original.replace("Keep", "Hold"))
  assert.ok((await call("block_apply", apply)).isError)
  await writeFile(join(root, file), original)
  assert.equal((await call("block_apply", apply)).data?.status, "applied")
  assert.equal((await call("block_apply", apply)).data?.status, "already_current")
  assert.equal(
    await readFile(join(root, file), "utf8"),
    original.replace("gate open", "gate status"),
  )
})
