import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { PassThrough } from "node:stream"
import { once } from "node:events"
import { createMcpServer, protocolVersions, serveStdio } from "../packages/cli/src/mcp.ts"
import { operations } from "../packages/cli/src/operations.ts"

const request = (id: number, method: string, params?: Record<string, unknown>) => ({
  jsonrpc: "2.0",
  id,
  method,
  ...(params ? { params } : {}),
})
type Result<T = unknown> =
  { result: T; error?: never } | { error: { code: number; message: string }; result?: never }
type Ok<T> = { result: T }
type ToolCall = { isError?: boolean; content: { text: string }[] }
type Initialized = {
  protocolVersion: string
  capabilities: { resources?: unknown }
  serverInfo: { name: string }
  instructions: string
}
type Tool = {
  name: string
  annotations: Record<string, boolean>
  inputSchema: { required: string[] }
  outputSchema?: unknown
  _meta: Record<string, unknown>
}
type ResourcePage = { resources: { uri: string; title: string }[]; nextCursor?: string }

test("stdio cancels the named in-flight call and still answers concurrent requests", async () => {
  const input = new PassThrough()
  const output = new PassThrough()
  let responses = ""
  let cancelled = false
  output.setEncoding("utf8").on("data", (chunk: string) => (responses += chunk))
  const served = serveStdio(
    {
      async handle(message, signal) {
        if (message.id === 1) {
          await once(signal!, "abort")
          cancelled = true
        }
        return { jsonrpc: "2.0", id: message.id!, result: {} }
      },
    },
    input,
    output,
  )
  input.end(
    [
      request(1, "tools/call"),
      { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1 } },
      request(2, "ping"),
    ]
      .map((message) => JSON.stringify(message) + "\n")
      .join(""),
  )
  await served
  assert.ok(cancelled)
  assert.equal(responses, '{"jsonrpc":"2.0","id":2,"result":{}}\n')
})

test("the default MCP profile offers Context and Check and refuses advanced tools", async () => {
  const server = createMcpServer({ root: ".", allow: ["read", "write"] })
  assert.deepEqual(
    server.tools().map((tool) => tool.name),
    ["docs_context", "contracts_check"],
  )
  assert.deepEqual(
    createMcpServer({ root: ".", allow: ["read"], allowProjectCode: false })
      .tools()
      .map((tool) => tool.name),
    ["docs_context"],
  )
  assert.equal(
    ((await server.handle(request(1, "tools/call", { name: "template_apply" }))) as Result).error
      ?.code,
    -32602,
  )
})

test("initialize negotiates the protocol and declares tools and resources", async () => {
  const server = createMcpServer({ advanced: true, root: ".", allow: ["read"] })
  const known = (await server.handle(
    request(1, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "t", version: "0" },
    }),
  )) as Ok<Initialized>
  assert.equal(known.result.protocolVersion, "2025-06-18")
  assert.deepEqual(known.result.capabilities, {
    tools: { listChanged: false },
    resources: { listChanged: false, subscribe: false },
  })
  assert.equal(known.result.serverInfo.name, "docs-sdk")
  const unknown = (await createMcpServer({ advanced: true, root: ".", allow: ["read"] }).handle(
    request(1, "initialize", { protocolVersion: "1999-01-01" }),
  )) as Ok<Initialized>
  assert.equal(
    unknown.result.protocolVersion,
    protocolVersions[0],
    "an unsupported request gets the newest supported version",
  )
  assert.deepEqual(((await server.handle(request(2, "ping"))) as Result).result, {})
  assert.equal(
    await server.handle({ jsonrpc: "2.0", method: "notifications/initialized" }),
    undefined,
    "notifications get no reply",
  )
})

test("empty and write-only grants omit published resources and read guidance", async () => {
  for (const allow of [[], ["write"]] as const) {
    const server = createMcpServer({ advanced: true, root: ".", allow })
    const init = ((await server.handle(request(1, "initialize"))) as Ok<Initialized>).result
    assert.equal(init.capabilities.resources, undefined)
    assert.doesNotMatch(init.instructions, /docs_search|docs:\/\//)
    for (const method of ["resources/list", "resources/read"])
      assert.equal(((await server.handle(request(2, method))) as Result).error?.code, -32601)
    const result = (
      (await server.handle(request(3, "tools/call", { name: "docs_read" }))) as Ok<ToolCall>
    ).result
    assert.match(
      JSON.parse(result.content[0].text).diagnostics[0].message,
      /requires read permission/,
    )
  }
})

test("read-only servers list only tools that change nothing, with annotations from the contract", async () => {
  const readOnly = createMcpServer({ advanced: true, root: ".", allow: ["read"] })
  await readOnly.handle(request(1, "initialize", { protocolVersion: "2025-06-18" }))
  const tools = ((await readOnly.handle(request(2, "tools/list"))) as Ok<{ tools: Tool[] }>).result
    .tools
  assert.deepEqual(
    tools.map((tool) => tool.name),
    operations
      .filter((operation) => operation.effect === "read" && !operation.changes.length)
      .map((operation) => operation.id.replaceAll(".", "_")),
  )
  assert.ok(!tools.some((tool) => tool.name === "template_plan" || tool.name === "docs_build"))
  const trace = tools.find((tool) => tool.name === "semantic_trace")!
  assert.deepEqual(trace.annotations, {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  })
  assert.equal(trace.inputSchema.required[0], "id")
  assert.ok(trace.outputSchema, "structured output on 2025-06-18")
  assert.equal(
    tools.find((tool) => tool.name === "docs_read")!.outputSchema,
    undefined,
    "nullable results have no output schema",
  )

  const writer = createMcpServer({ advanced: true, root: ".", allow: ["read", "write"] })
  await writer.handle(request(1, "initialize", { protocolVersion: "2024-11-05" }))
  const all = ((await writer.handle(request(2, "tools/list"))) as Ok<{ tools: Tool[] }>).result
    .tools
  assert.equal(all.length, operations.length)
  for (const operation of operations) {
    assert.ok(operation.reads?.length, operation.id)
    assert.deepEqual(
      all.find((tool) => tool.name === operation.id.replaceAll(".", "_"))!._meta[
        "docs-sdk.dev/reads"
      ],
      operation.reads,
    )
  }
  assert.equal(all.find((tool) => tool.name === "template_apply")!.annotations.readOnlyHint, false)
  for (const name of ["docs_build", "template_plan"])
    assert.equal(all.find((tool) => tool.name === name)!.annotations.idempotentHint, false, name)
  assert.equal(all.find((tool) => tool.name === "template_apply")!.annotations.idempotentHint, true)
  assert.ok(
    all.every((tool) => tool.outputSchema === undefined),
    "older protocols get no output schemas",
  )
})

test("calls report failures as tool errors and hidden tools are refused and audited", async () => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-mcp-"))
  try {
    const server = createMcpServer({ advanced: true, root, allow: ["read"] })
    await server.handle(request(1, "initialize", { protocolVersion: "2025-06-18" }))
    const missing = (
      (await server.handle(
        request(2, "tools/call", {
          name: "docs_read",
          arguments: { identity: { scope: "guide", id: "x" } },
        }),
      )) as Ok<ToolCall>
    ).result
    assert.equal(missing.isError, true)
    assert.equal(JSON.parse(missing.content[0].text).diagnostics[0].code, "DOCS_BUILD_MISSING")
    const invalid = (
      (await server.handle(
        request(3, "tools/call", { name: "semantic_trace", arguments: { id: 7 } }),
      )) as Ok<ToolCall>
    ).result
    assert.equal(JSON.parse(invalid.content[0].text).diagnostics[0].code, "DOCS_OPERATION_INPUT")
    const malformed = (await server.handle(
      request(8, "tools/call", { name: "semantic_trace", arguments: null }),
    )) as Result
    assert.equal(malformed.error!.code, -32602)
    const hidden = (
      (await server.handle(
        request(4, "tools/call", { name: "template_plan", arguments: {} }),
      )) as Ok<ToolCall>
    ).result
    assert.deepEqual([hidden.isError, JSON.parse(hidden.content[0].text).status], [true, "denied"])
    const log = (await readFile(join(root, ".docs-sdk/audit.jsonl"), "utf8"))
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as { operation: string; status: string; request: string })
    assert.deepEqual(
      log.map((record) => [record.operation, record.status]),
      [["template.plan", "denied"]],
    )
    assert.match(log[0].request, /^[0-9a-f]{64}$/)
    assert.equal(
      ((await server.handle(request(5, "tools/call", { name: "nope" }))) as Result).error!.code,
      -32602,
    )
    assert.equal(
      ((await server.handle(request(6, "prompts/list"))) as Result).error!.code,
      -32601,
      "prompts are not offered",
    )
    assert.equal(
      ((await server.handle({ id: 7, method: "ping" } as never)) as Result).error!.code,
      -32600,
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("published pages are resources: listed with their editions, read by URI only, empty before a build", async () => {
  const root = await mkdtemp(join(tmpdir(), "docs-mcp-resources-"))
  try {
    const server = createMcpServer({ advanced: true, root, allow: ["read"] })
    assert.deepEqual(((await server.handle(request(1, "resources/list"))) as Result).result, {
      resources: [],
    })
    const site = join(root, "dist/site")
    await mkdir(join(site, "content/components/locale/fr/disclosure"), { recursive: true })
    await writeFile(
      join(site, "content/components/locale/fr/disclosure/index.md"),
      "# Divulgation\n",
    )
    await writeFile(join(site, "secret.txt"), "not a resource")
    await writeFile(
      join(site, "manifest.json"),
      JSON.stringify({
        schemaVersion: 1,
        buildRevision: "b",
        documents: [
          {
            key: "k",
            identity: { scope: "components", id: "disclosure", dimensions: { locale: "fr" } },
            route: "/components/locale/fr/disclosure/",
            title: "Divulgation",
            description: "Afficher du contenu.",
            mode: "template",
            provenance: [],
            sections: [],
            markdown: "content/components/locale/fr/disclosure/index.md",
          },
        ],
      }),
    )
    const listed = ((await server.handle(request(2, "resources/list"))) as Ok<ResourcePage>).result
      .resources
    assert.deepEqual(listed, [
      {
        uri: "docs://site/content/components/locale/fr/disclosure/index.md",
        name: "document:components/disclosure@locale=fr",
        title: "Divulgation (fr)",
        mimeType: "text/markdown",
        description: "Afficher du contenu.",
      },
    ])
    const read = (
      (await server.handle(request(3, "resources/read", { uri: listed[0].uri }))) as Ok<{
        contents: unknown
      }>
    ).result
    assert.deepEqual(read.contents, [
      { uri: listed[0].uri, mimeType: "text/markdown", text: "# Divulgation\n" },
    ])
    for (const uri of [
      "docs://site/secret.txt",
      "docs://site/../manifest.json",
      "file:///etc/hosts",
    ]) {
      const refused = (await server.handle(request(4, "resources/read", { uri }))) as Result
      assert.equal(refused.error?.code, -32002, uri)
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("a host can allow published reads while excluding execution of project modules", async () => {
  const root = await mkdtemp(join(tmpdir(), "docs-mcp-trust-"))
  try {
    const { execute } = await import("../packages/cli/src/operations.ts")
    await mkdir(join(root, "content"))
    await writeFile(join(root, "docs.config.ts"), 'throw new Error("project module ran")')
    const restricted = createMcpServer({
      advanced: true,
      root,
      allow: ["read", "write"],
      allowProjectCode: false,
    })
    const list = restricted.tools().map((tool) => tool.name)
    assert.ok(
      list.includes("docs_read") &&
        list.includes("template_preview") &&
        list.includes("docs_verify"),
    )
    for (const name of [
      "docs_build",
      "docs_validate",
      "docs_impact",
      "docs_review",
      "template_inspect",
      "contracts_check",
      "docs_derivations",
    ]) {
      assert.ok(!list.includes(name))
      const denied = (await restricted.handle(request(1, "tools/call", { name }))) as Ok<ToolCall>
      assert.equal(
        JSON.parse(denied.result.content[0].text).diagnostics[0].code,
        "DOCS_PROJECT_CODE_DENIED",
      )
    }
    const denied = await execute(root, { operation: "docs.validate" }, ["read"], false)
    assert.equal(denied.status, "denied")
    assert.equal(denied.diagnostics[0]?.code, "DOCS_PROJECT_CODE_DENIED")
    const allowed = await execute(
      root,
      { operation: "docs.read", input: { identity: { scope: "guide", id: "a" } } },
      ["read"],
      false,
    )
    assert.equal(allowed.diagnostics[0]?.code, "DOCS_BUILD_MISSING")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("MCP resource pages have bounded size and cursors cannot mix published revisions", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-mcp-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const site = join(root, "dist/site")
  await mkdir(site, { recursive: true })
  const documents = Array.from({ length: 213 }, (_, i) => ({
    identity: { scope: "guide", id: String(i), dimensions: {} },
    title: String(i),
    markdown: "pages/" + i + ".md",
  }))
  const publish = (buildRevision: string) =>
    writeFile(join(site, "manifest.json"), JSON.stringify({ buildRevision, documents }))
  await publish("first")
  const server = createMcpServer({ advanced: true, root, allow: ["read"] })
  const list = async (cursor?: string) =>
    (await server.handle(
      request(1, "resources/list", cursor === undefined ? {} : { cursor }),
    )) as Result<ResourcePage>
  const first = (await list()).result!
  const second = (await list(first.nextCursor)).result!
  const third = (await list(second.nextCursor)).result!
  assert.deepEqual(
    [first, second, third].map((page) => page.resources.length),
    [100, 100, 13],
  )
  assert.deepEqual(
    [first, second, third].flatMap((page) =>
      page.resources.map((item: { title: string }) => item.title),
    ),
    documents.map((doc) => doc.title),
  )
  assert.equal(third.nextCursor, undefined)
  assert.equal((await list("not-a-cursor")).error?.code, -32602)
  await publish("second")
  assert.equal((await list(first.nextCursor)).error?.code, -32602)
})
