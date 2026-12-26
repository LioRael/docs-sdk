import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { resolve } from "node:path"
import test from "node:test"
import { guideTopics, topicGuide } from "../packages/cli/src/guide-topics.js"
import { operations } from "../packages/cli/src/operations.js"

function guide(...options: string[]) {
  return spawnSync(process.execPath, [resolve("packages/cli/dist/cli.js"), "guide", ...options], {
    encoding: "utf8",
  })
}

test("short installed guide routes to a single topic with existing operations", () => {
  const overview = guide()
  assert.equal(overview.status, 0, overview.stderr)
  assert.match(overview.stdout, /--topic <topic>/)
  const ids = new Set(operations.map(({ id }) => id))
  for (const [name, { operations: referenced, title }] of Object.entries(guideTopics)) {
    assert.ok(
      referenced.every((id) => ids.has(id)),
      name,
    )
    const response = topicGuide(name)
    assert.match(response, new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    assert.ok(Buffer.byteLength(response) < 1500, name)
  }
  const topic = guide("--topic", "agent")
  assert.equal(topic.status, 0, topic.stderr)
  assert.equal(topic.stdout, topicGuide("agent"))
  assert.match(topic.stdout, /Read its Markdown directly/)
  assert.match(topic.stdout, /--compact --limit 1/)
  assert.match(topic.stdout, /citation: results\[i\]\.citation/)
  assert.doesNotMatch(topic.stdout, /docs.deploy.prepare/)
})

test("single-operation guide prints the actual schema including query variants", () => {
  const response = guide("--operation", "docs.context")
  assert.equal(response.status, 0, response.stderr)
  const schemaText = response.stdout.match(/```json\n([^\n]+)\n```/)?.[1]
  assert.ok(schemaText)
  assert.deepEqual(
    JSON.parse(schemaText),
    operations.find(({ id }) => id === "docs.context")?.input,
  )
  assert.match(response.stdout, /changes nothing/)
  assert.match(response.stdout, /Canonical: docs op docs.context/)
  assert.doesNotMatch(response.stdout, /### docs\.build/)
  assert.notEqual(guide("--topic", "unknown").status, 0)
  assert.notEqual(guide("--operation", "unknown").status, 0)
  assert.notEqual(guide("--topic", "agent", "--advanced").status, 0)
})

function mcpTools(...flags: string[]) {
  const method = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }
  const response = spawnSync(
    process.execPath,
    [resolve("packages/cli/dist/cli.js"), "mcp", ...flags],
    { encoding: "utf8", input: JSON.stringify(method) + "\n" },
  )
  assert.equal(response.status, 0, response.stderr)
  return JSON.parse(response.stdout) as {
    result: { tools: { name: string; annotations: { readOnlyHint: boolean } }[] }
  }
}

test("focused MCP discovery is bounded and does not grant permissions", () => {
  const topic = mcpTools("--topic", "agent", "--no-project-code")
  assert.deepEqual(topic.result.tools.map(({ name }) => name).sort(), ["docs_context", "docs_read"])
  assert.ok(topic.result.tools.every((tool) => tool.annotations.readOnlyHint))
  assert.ok(Buffer.byteLength(JSON.stringify(topic)) < 2500)
  const advanced = mcpTools("--advanced", "--no-project-code")
  assert.ok(JSON.stringify(topic).length * 2 < JSON.stringify(advanced).length)
  const maintenance = mcpTools("--topic", "autopilot", "--no-project-code")
  assert.deepEqual(maintenance.result.tools.map((tool) => tool.name).sort(), [
    "autopilot_history",
    "autopilot_references",
    "autopilot_show",
  ])
  assert.ok(maintenance.result.tools.every((tool) => tool.annotations.readOnlyHint))
  const writing = mcpTools("--topic", "autopilot", "--allow", "read,write")
  assert.deepEqual(
    writing.result.tools.map((tool) => tool.name).sort(),
    guideTopics.autopilot.operations.map((id) => id.replace(".", "_")).sort(),
  )
  assert.equal(
    writing.result.tools.find((tool) => tool.name === "autopilot_run")?.annotations.readOnlyHint,
    false,
  )
  assert.equal(
    writing.result.tools.find((tool) => tool.name === "autopilot_acknowledge")?.annotations
      .readOnlyHint,
    false,
  )
  const content = mcpTools("--topic", "content", "--no-project-code")
  assert.ok(!content.result.tools.some(({ name }) => name.endsWith("_apply")))
  const invalid = spawnSync(
    process.execPath,
    [resolve("packages/cli/dist/cli.js"), "mcp", "--topic", "agent", "--advanced"],
    { encoding: "utf8" },
  )
  assert.notEqual(invalid.status, 0)
  assert.match(invalid.stderr, /cannot be combined/)
})

test("local Agent locale hints defer to explicit choices and avoid ambiguity", async () => {
  const { suggestAgentLocale } = await import("../packages/cli/src/operations-context.js")
  const make = (...locales: string[]) => ({
    documents: locales.map((locale) => ({ identity: { dimensions: { locale } } })),
  })
  const query = "如何在中文文档中用 Tabs 绑定同一个阅读偏好？"
  const bilingual = make("en", "zh-CN")
  assert.deepEqual(suggestAgentLocale(bilingual, query, { framework: "react" }), {
    framework: "react",
    locale: "zh-CN",
  })
  assert.deepEqual(suggestAgentLocale(bilingual, query, { locale: "en" }), { locale: "en" })
  assert.deepEqual(suggestAgentLocale(bilingual, "请用英文说明中文文档如何设置", {}), {})
  assert.deepEqual(suggestAgentLocale(bilingual, "文档を日本語で設定するには？", {}), {})
  assert.deepEqual(suggestAgentLocale(make("en", "zh-Hant", "zh-CN"), query, {}), {})
  assert.deepEqual(suggestAgentLocale(make("en"), query, {}), {})
  assert.deepEqual(suggestAgentLocale(bilingual, "Tabs configuration", {}), {})
})
