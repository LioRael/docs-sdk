import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { createRemoteMcpServer } from "@docs-sdk-dev/cli"
import type { RetrievalCitation } from "@docs-sdk-dev/reader/retrieval"
import dataset from "../apps/web/content/evals/retrieval.json" with { type: "json" }

// Exercise deployed MCP behavior against the exact publication evaluated by docs eval.
const server = createRemoteMcpServer({
  url: "https://site.invalid/",
  async fetch(input) {
    return new Response(
      await readFile(
        join("apps/web/dist/site", decodeURIComponent(new URL(String(input)).pathname)),
      ),
    )
  },
})
let sequence = 0
async function call<T>(name: string, args: object) {
  const reply = await server.handle({
    jsonrpc: "2.0",
    id: ++sequence,
    method: "tools/call",
    params: { name, arguments: args },
  })
  assert.ok(reply && "result" in reply, JSON.stringify(reply))
  const result = reply.result as { isError: boolean; content: { text: string }[] }
  const text = result.content[0].text
  assert.equal(result.isError, false, text)
  return JSON.parse(text) as T
}

type Hit = { citation: RetrievalCitation; markdown: string }
const evidence = new Map([
  ["reference-config-zh-cn", ["site.githubUrl", "顶栏", "仓库链接"]],
  ["site-dev", ["last successful build", "cannot compile"]],
  ["sdk-reader-zh-cn", ['section: "body"', "read"]],
])
const summary = {
  original: { hits: 0, questions: 0 },
  alternate: { hits: 0, questions: 0 },
  editions: { hits: 0, questions: 0 },
  evidence: 0,
  citationsReopened: 0,
}
for (const { id, question, context, expect } of dataset.questions) {
  const group = id.startsWith("alternate-")
    ? summary.alternate
    : id.startsWith("editions-")
      ? summary.editions
      : summary.original
  group.questions++
  const { results } = await call<{ results: Hit[] }>("docs_context", {
    query: question,
    ...(context && { context }),
  })
  const hit = results.find(
    ({ citation }) =>
      citation.section.split("@")[0] === expect.section && citation.sources.includes(expect.source),
  )
  assert.ok(hit, `${id}: no excerpt from ${expect.source}`)
  group.hits++
  const facts = evidence.get(id)
  if (facts) {
    for (const fact of facts) assert.ok(hit.markdown.includes(fact), `${id}: missing ${fact}`)
    summary.evidence++
  }
  for (const { citation, markdown } of results) {
    const read = await call<{ markdown: string; inventoryRevision: string; buildRevision: string }>(
      "docs_read",
      { citation },
    )
    assert.equal(read.buildRevision, citation.revision)
    assert.equal(read.inventoryRevision, citation.inventoryRevision)
    assert.ok(
      markdown.trim() && read.markdown.includes(markdown),
      `${id}: excerpt differs from ${citation.route}`,
    )
    summary.citationsReopened++
  }
}
assert.equal(summary.evidence, evidence.size)
console.log(JSON.stringify(summary))
