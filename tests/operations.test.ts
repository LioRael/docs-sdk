import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import {
  defineOperation,
  describeOperations,
  DocsError,
  executeOperation,
  validateSchema,
  type AuditRecord,
  type JsonSchema,
  type OperationResponse,
} from "@docs-sdk-dev/core"
import { mkdir, mkdtemp, rm } from "node:fs/promises"
import { resolve } from "node:path"
import { execute, operations } from "../packages/cli/src/operations.ts"

const digest = (text: string) => createHash("sha256").update(text).digest("hex")
const echo = defineOperation({
  id: "test.echo",
  version: 2,
  summary: "Echo a name.",
  effect: "read",
  changes: [],
  idempotent: true,
  input: {
    type: "object",
    required: ["name"],
    additionalProperties: false,
    properties: { name: { type: "string", minLength: 1 } },
  },
  output: { type: "object", required: ["greeting"] },
  run: async ({ name }: { name: string }) =>
    name === "broken"
      ? { wrong: true }
      : name === "fail"
        ? Promise.reject(new DocsError("DOCS_TEST_FAILED", "Asked to fail.", { field: "name" }))
        : { greeting: `Hello ${name}` },
})
const write = defineOperation({
  id: "test.write",
  version: 1,
  summary: "Change sources.",
  effect: "write",
  changes: ["sources"],
  idempotent: false,
  input: { type: "object" },
  output: { type: "object" },
  run: async () => ({ written: true }),
})
const registry = [echo, write]
async function run(
  request: Parameters<typeof executeOperation>[1],
  allow: ("read" | "write")[] = ["read", "write"],
) {
  const audits: AuditRecord[] = []
  const response = await executeOperation(registry, request, {
    host: {},
    allow,
    digest,
    now: () => 0,
    onAudit: (record) => {
      audits.push(record)
    },
  })
  return { response, audits }
}

test("operation contracts reject numbers that JSON cannot represent", async () => {
  const numeric = defineOperation({
    id: "test.numeric",
    version: 1,
    summary: "Test a JSON number.",
    effect: "read",
    changes: [],
    idempotent: true,
    input: { type: "object", required: ["value"], properties: { value: { type: "number" } } },
    output: { type: "number" },
    run: async (input: { value: number }) => input.value / 0,
  })
  const run = (value: number) =>
    executeOperation(
      [numeric],
      { operation: numeric.id, input: { value } },
      { host: {}, allow: ["read"], digest },
    )
  const input = await run(NaN)
  assert.equal(input.status, "invalid")
  assert.equal(input.diagnostics[0]?.field, "input.value")
  const result = await run(1)
  assert.equal(result.status, "error")
  assert.equal(result.diagnostics[0]?.code, "DOCS_OPERATION_OUTPUT")
})

test("the schema subset checks types, required and unknown fields, enums, patterns and nesting", () => {
  const schema: JsonSchema = {
    type: "object",
    required: ["id"],
    additionalProperties: false,
    properties: {
      id: { type: "string", pattern: "^[a-z]+$" },
      mode: { enum: ["a", "b"] },
      tags: { type: "array", items: { type: "string" } },
      context: { type: "object", additionalProperties: { type: "string" } },
    },
  }
  assert.deepEqual(
    validateSchema(schema, { id: "ok", mode: "a", tags: ["x"], context: { locale: "fr" } }),
    [],
  )
  assert.deepEqual(
    validateSchema(schema, {
      id: "Bad",
      mode: "c",
      tags: [1],
      context: { locale: 2 },
      extra: true,
    }).map((issue) => issue.path),
    ["input.id", "input.mode", "input.tags.0", "input.context.locale", "input.extra"],
  )
  assert.deepEqual(validateSchema(schema, null), [
    { path: "input", message: "Expected object, got null." },
  ])
  assert.deepEqual(validateSchema({ type: "number" }, 3), [], "an integer is a number")
})

test("a valid read returns the result in a stable envelope and is not audited", async () => {
  const { response, audits } = await run({ operation: "test.echo", input: { name: "Ada" } }, [
    "read",
  ])
  assert.deepEqual(response, {
    schemaVersion: 1,
    operation: "test.echo",
    version: 2,
    effect: "read",
    status: "ok",
    result: { greeting: "Hello Ada" },
    diagnostics: [],
    audit: { request: response.audit.request, durationMs: 0 },
  })
  assert.match(response.audit.request, /^[0-9a-f]{64}$/)
  assert.deepEqual(audits, [])
})

test("unknown operations, version pins, input and output contract breaks and failures are diagnostics, not throws", async () => {
  const cases: [Parameters<typeof executeOperation>[1], string, string][] = [
    [{ operation: "test.missing" }, "invalid", "DOCS_OPERATION_UNKNOWN"],
    [
      { operation: "test.echo", version: 1, input: { name: "Ada" } },
      "invalid",
      "DOCS_OPERATION_VERSION",
    ],
    [{ operation: "test.echo", input: { name: "" } }, "invalid", "DOCS_OPERATION_INPUT"],
    [{ operation: "test.echo", input: { name: "broken" } }, "error", "DOCS_OPERATION_OUTPUT"],
    [{ operation: "test.echo", input: { name: "fail" } }, "error", "DOCS_TEST_FAILED"],
  ]
  for (const [request, status, code] of cases) {
    const { response } = await run(request)
    assert.deepEqual(
      [response.status, response.diagnostics[0]!.code],
      [status, code],
      JSON.stringify(request),
    )
    assert.equal(response.result, undefined)
  }
})

test("writes need permission, and every state-changing request is audited however it ends", async () => {
  const denied = await run({ operation: "test.write" }, ["read"])
  assert.deepEqual(
    [denied.response.status, denied.response.diagnostics[0]!.code],
    ["denied", "DOCS_OPERATION_DENIED"],
  )
  assert.deepEqual(
    denied.audits.map((record) => [record.operation, record.status, record.diagnostics]),
    [["test.write", "denied", ["DOCS_OPERATION_DENIED"]]],
  )
  const allowed = await run({ operation: "test.write" })
  assert.deepEqual(
    [allowed.response.status, allowed.audits[0]!.status, allowed.audits[0]!.changes],
    ["ok", "ok", ["sources"]],
  )
  assert.equal(
    allowed.audits[0]!.request,
    denied.audits[0]!.request,
    "the same request has the same digest",
  )
})

test("the host registry is a complete, discoverable contract", () => {
  const described = describeOperations(operations)
  assert.equal(new Set(described.map((operation) => operation.id)).size, described.length)
  assert.ok(described.every((operation) => !("run" in operation)))
  assert.deepEqual(
    JSON.parse(JSON.stringify(described)),
    described,
    "descriptions are plain JSON for agents",
  )
  for (const operation of described) {
    assert.equal(operation.input.type, "object", operation.id)
    for (const field of operation.output.required ?? [])
      assert.ok(
        Object.hasOwn(operation.output.properties ?? {}, field),
        `${operation.id} describes output.${field}`,
      )
    if (operation.effect === "read")
      assert.ok(
        operation.changes.every((state) => state === "host-state"),
        `${operation.id} is read but changes ${operation.changes}`,
      )
  }
  assert.deepEqual(
    described.filter((operation) => operation.effect === "write").map((operation) => operation.id),
    [
      "content.refactor.apply",
      "content.refactor.revert",
      "content.new.apply",
      "content.fix.apply",
      "autopilot.init",
      "autopilot.run",
      "autopilot.acknowledge",
      "autopilot.apply",
      "autopilot.revert",
      "content.scaffold.apply",
      "registry.source.apply",
      "registry.apply",
      "registry.migrate.apply",
      "template.registry.apply",
      "sources.sync",
      "sources.restore",
      "block.apply",
      "content.replace",
      "content.upgrade.apply",
      "fragment.apply",
      "navigation.apply",
      "content.mdx.apply",
      "module.publish",
      "docs.build",
      "docs.deploy.prepare",
      "docs.prepare-web",
      "docs.build.isolated",
      "docs.rollback",
      "template.plan",
      "template.apply",
      "guides.verify",
      "docs.migrate.apply",
      "docs.derivations.confirm",
    ],
  )
})

test("read operations on an unbuilt project say to build it, and an out-of-range search limit is refused first", async () => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/unbuilt-"))
  try {
    const run = async (operation: string, input: unknown) => {
      const response = await execute(root, { operation, input } as Parameters<typeof execute>[1], [
        "read",
      ])
      return [response.status, response.diagnostics[0]?.code, response.diagnostics[0]?.field]
    }
    for (const [operation, input] of [
      ["docs.read", { identity: { scope: "guide", id: "x" } }],
      ["semantic.trace", { id: "document:guide/x" }],
      ["semantic.entity", { id: "document:guide/x" }],
      ["docs.search", { query: "install" }],
    ] as const)
      assert.deepEqual(
        await run(operation, input),
        ["error", "DOCS_BUILD_MISSING", undefined],
        operation,
      )
    for (const limit of [0, 21])
      assert.deepEqual(
        await run("docs.search", { query: "install", limit }),
        ["error", "DOCS_OPERATION_INPUT", "input.limit"],
        String(limit),
      )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("hosts can exclude operations with undeclared project-code requirements", async () => {
  const request = { operation: echo.id, input: { name: "Ada" } }
  const options = { host: {}, allow: ["read"] as const, digest, allowProjectCode: false }
  assert.equal(
    (await executeOperation([echo], request, options)).diagnostics[0]?.code,
    "DOCS_PROJECT_CODE_DENIED",
  )
  assert.equal(
    (await executeOperation([{ ...echo, projectCode: "none" }], request, options)).status,
    "ok",
  )
  assert.ok(operations.every((operation) => ["required", "none"].includes(operation.projectCode!)))
})

test("operation inputs preserve explicit null, count Unicode characters and validate owned JSON fields", async () => {
  const op = defineOperation({
    id: "nullable",
    version: 1,
    summary: "Read nullable input",
    effect: "read",
    changes: [],
    idempotent: true,
    input: { type: ["object", "null"] },
    output: { type: "boolean" },
    async run(input: unknown) {
      return input === null
    },
  })
  const options = { host: {}, allow: ["read"] as const, digest }
  const supplied = await executeOperation([op], { operation: op.id, input: null }, options)
  const omitted = await executeOperation([op], { operation: op.id }, options)
  assert.deepEqual(
    [supplied.status, supplied.result, omitted.status, omitted.result],
    ["ok", true, "ok", false],
  )
  assert.notEqual(supplied.audit.request, omitted.audit.request)
  assert.equal(validateSchema({ minLength: 2 }, "📗").length, 1)
  assert.deepEqual(validateSchema({ minLength: 2 }, "📗文"), [])
  const strict: JsonSchema = {
    type: "object",
    properties: { title: { type: "string" } },
    required: ["title"],
    additionalProperties: false,
  }
  assert.deepEqual(
    validateSchema(strict, Object.create({ title: "Inherited" })).map((issue) => issue.path),
    ["input.title"],
  )
  assert.deepEqual(
    validateSchema(strict, { title: "Owned", constructor: "unexpected" }).map(
      (issue) => issue.path,
    ),
    ["input.constructor"],
  )
})

test("source write contracts distinguish a committed edit from an already current retry", () => {
  for (const id of [
    "block.apply",
    "content.replace",
    "content.upgrade.apply",
    "fragment.apply",
    "navigation.apply",
    "content.mdx.apply",
  ]) {
    const { output } = operations.find((operation) => operation.id === id)!
    for (const [status, sourceApplied] of [
      ["applied", true],
      ["already_current", false],
    ] as const) {
      assert.deepEqual(validateSchema(output, { status, sourceApplied }), [], id)
      assert.ok(validateSchema(output, { status, sourceApplied: !sourceApplied }).length, id)
    }
  }
})

test("the template plan contract requires the result fields needed for its status", () => {
  const { output } = operations.find((operation) => operation.id === "template.plan")!
  assert.deepEqual(validateSchema(output, { status: "no_changes" }), [])
  for (const status of ["invalid", "incomplete"]) {
    assert.ok(validateSchema(output, { status }).length)
    assert.deepEqual(
      validateSchema(output, {
        status,
        diagnostics: [{ code: "DOCS_PLAN_STALE", severity: "error", message: "Stale." }],
      }),
      [],
    )
  }
  assert.ok(
    validateSchema(output, { status: "ready" }).length,
    "a ready response must carry the plan and review evidence",
  )
})

test("schema-backed operation calls infer wire types, validate transformed input and retain authorization", async () => {
  const { createOperationClient, defineOperation, portableSchema, schema } =
    await import("@docs-sdk-dev/core")
  const length = portableSchema<string, number>(
    {
      "~standard": {
        vendor: "test",
        version: 1,
        validate(value) {
          return typeof value === "string" && value.length
            ? { value: value.length }
            : { issues: [{ message: "Expected a name." }] }
        },
      },
    },
    { type: "string" },
  )
  const op = defineOperation({
    id: "sample.names",
    version: 1,
    summary: "Measure names.",
    effect: "write",
    changes: ["host-state"],
    idempotent: true,
    input: schema.object({
      names: schema.array(length),
      unit: schema.optional(schema.literal("characters")),
    }),
    output: schema.number(),
    run: async ({ names }) => names.reduce((total, n) => total + n, 0),
  })
  const client = createOperationClient([op], { host: {}, allow: ["write"], digest })
  const result: number | undefined = (await client.run(op, { names: ["ab", "c"] })).result
  assert.equal(result, 3)
  assert.equal((await client.run(op, { names: [""] })).diagnostics[0]?.field, "input.names.0")
  // @ts-expect-error The wire format takes names even though the handler receives lengths.
  assert.equal((await client.run(op, { names: [3] })).status, "invalid")
  assert.equal(
    (
      await createOperationClient([op], { host: {}, allow: ["read"], digest }).run(op, {
        names: ["a"],
      })
    ).status,
    "denied",
  )
  assert.deepEqual(JSON.parse(JSON.stringify(describeOperations([op]))), describeOperations([op]))
})

test("the unified operation entry preserves handler and wire types for portable, JSON and mixed schemas", async () => {
  const { createOperationClient, portableSchema } = await import("@docs-sdk-dev/core")
  const length = portableSchema<string, number>(
    {
      "~standard": {
        vendor: "test",
        version: 1,
        validate(text) {
          return typeof text === "string"
            ? { value: text.length }
            : { issues: [{ message: "Expected a string." }] }
        },
      },
    },
    { type: "string" },
    { type: "number" },
  )
  const base = {
    id: "legacy",
    version: 1,
    summary: "Repeat text.",
    effect: "read",
    changes: [],
    idempotent: true,
  } as const
  const legacy = defineOperation({
    ...base,
    input: { type: "number" },
    output: { type: "string" },
    run: async (count: number, host: { prefix: string }) => host.prefix.repeat(count),
  })
  const both = defineOperation({
    ...base,
    id: "both",
    input: length,
    output: length,
    run: async (count, host: { prefix: string }) => host.prefix.repeat(count),
  })
  const inputOnly = defineOperation({
    ...base,
    id: "input",
    input: length,
    output: { type: "number" },
    run: async (count) => count * 2,
  })
  const outputOnly = defineOperation({
    ...base,
    id: "output",
    input: { type: "number" },
    output: length,
    run: async (count: number) => "x".repeat(count),
  })
  const client = createOperationClient([legacy, both, inputOnly, outputOnly], {
    host: { prefix: "ab" },
    allow: ["read"],
    digest,
  })
  const legacyResult = await client.run(legacy, 2)
  const portableResult = await client.run(both, "cat")
  assert.equal(legacyResult.result?.toUpperCase(), "ABAB")
  assert.equal(portableResult.result?.toFixed(1), "6.0")
  assert.equal((await client.run(inputOnly, "abcd")).result, 8)
  assert.equal((await client.run(outputOnly, 4)).result, 4)
  // @ts-expect-error raw JSON operation uses the handler's input type.
  assert.equal((await client.run(legacy, "2")).status, "invalid")
  // @ts-expect-error callers provide the original string, not the parsed length.
  assert.equal((await client.run(both, 3)).status, "invalid")
  // @ts-expect-error numeric wire output cannot be assigned to string.
  const wrongResult: string | undefined = portableResult.result
  // @ts-expect-error the inferred legacy result is a string.
  const wrongLegacy: number | undefined = legacyResult.result
  // @ts-expect-error the output validator accepts strings from the handler.
  defineOperation({ ...base, input: length, output: length, run: async () => 4 })
  // @ts-expect-error the validator may produce any number.
  defineOperation({ ...base, input: length, output: length, run: async (_count: 1) => "one" })
})

test("trusted extension operations use the same wire schemas, transforms and dispatch in separate config module instances", async (t) => {
  const { writeFile } = await import("node:fs/promises")
  const { projectOperations } = await import("../packages/cli/src/operations.ts")
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/ext-ops-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineOperation, portableSchema, schema } from "@docs-sdk-dev/core"
    import {defineExtension} from "@docs-sdk-dev/core/extensions"
    const normalized = portableSchema({"~standard": { version: 1, vendor: "fixture", validate(value) {
      return typeof value === "string" ? {value:value.length} : {issues:[{message:"Expected text."}]}
    }}}, {type:"string"}, {type:"number"})
    export default {extensions:[defineExtension({id:"measure", version:"1", operations:[defineOperation({
      id:"text.measure",version:1,summary:"Measure the text",effect:"read",changes:[],projectCode:"required",idempotent:true,
      input:schema.object({text:normalized}),output:normalized,run:async ({text})=>"x".repeat(text)})]})]}`,
  )
  await assert.rejects(projectOperations(root, true, false), { code: "DOCS_PROJECT_CODE_DENIED" })
  const registry = await projectOperations(root, true, true)
  const response = await execute(
    root,
    { operation: "text.measure", input: { text: "hello" } },
    ["read"],
    true,
    registry,
  )
  assert.equal(response.status, "ok", JSON.stringify(response.diagnostics))
  assert.equal(response.result, 5)
  assert.equal(
    describeOperations(registry).find((op) => op.id === "text.measure")?.output.type,
    "number",
  )
  const { execFileSync } = await import("node:child_process")
  const command = [resolve("packages/cli/dist/cli.js"), "--root", root]
  const catalog = JSON.parse(
    execFileSync(process.execPath, [...command, "operations", "--extensions"], {
      encoding: "utf8",
    }),
  ) as { id: string }[]
  assert.ok(catalog.some((op: { id: string }) => op.id === "text.measure"))
  const result = JSON.parse(
    execFileSync(
      process.execPath,
      [
        ...command,
        "op",
        "text.measure",
        '{"text":"third party"}',
        "--extensions",
        "--allow",
        "read",
      ],
      { encoding: "utf8" },
    ),
  ) as { result: unknown }
  assert.equal(result.result, 11)
})

test("the CLI preserves the operation outcome if writing the audit log fails", async (t) => {
  const { readFile, writeFile } = await import("node:fs/promises")
  const { spawnSync } = await import("node:child_process")
  // Keep the fixture under the workspace so the trusted config can resolve its SDK imports.
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/audit-ops-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, ".docs-sdk/audit.jsonl"), { recursive: true })
  await writeFile(
    resolve(root, "docs.config.ts"),
    `import { defineOperation, DocsError, schema } from "@docs-sdk-dev/core"
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    import { appendFile } from "node:fs/promises"
    import { fileURLToPath } from "node:url"
    export default {extensions:[defineExtension({id:"audit", version:"1", operations:[defineOperation({
      id:"test.audit-write",version:1,summary:"Append a fixture record",effect:"write",changes:["sources"],projectCode:"required",idempotent:false,
      input:schema.object({value:schema.string()}),output:{type:"object",required:["written"]},run:async ({value})=>{
        if(value==="fail") throw new DocsError("DOCS_TEST_FAILED","Fixture handler failed.")
        await appendFile(fileURLToPath(new URL("./writes.txt",import.meta.url)),value+"\\n")
        return {written:true}
      }})]})]}`,
  )
  const run = (value: string, allow: "read" | "write") =>
    spawnSync(
      process.execPath,
      [
        resolve("packages/cli/dist/cli.js"),
        "--root",
        root,
        "op",
        "test.audit-write",
        JSON.stringify({ value }),
        "--extensions",
        "--allow",
        allow,
      ],
      { encoding: "utf8" },
    )
  const auditFailure = "failed"
  const denied = run("denied", "read")
  assert.equal(denied.status, 1)
  assert.match(denied.stdout, /"status": "denied"/, denied.stderr)
  assert.match(denied.stdout, /DOCS_OPERATION_DENIED/)
  assert.equal((JSON.parse(denied.stdout) as OperationResponse).audit.persistence, auditFailure)
  await assert.rejects(readFile(resolve(root, "writes.txt")), { code: "ENOENT" })

  const result = run("accepted", "write")
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /"status": "ok"/)
  const envelope = JSON.parse(result.stdout) as OperationResponse
  assert.equal(envelope.audit.persistence, auditFailure)
  assert.deepEqual(envelope.result, { written: true })

  const failure = run("fail", "write")
  assert.equal(failure.status, 1)
  assert.match(failure.stdout, /"status": "error"/, failure.stderr)
  assert.match(failure.stdout, /DOCS_TEST_FAILED/)
  assert.equal((JSON.parse(failure.stdout) as OperationResponse).audit.persistence, auditFailure)
  assert.equal(await readFile(resolve(root, "writes.txt"), "utf8"), "accepted\n")
})
