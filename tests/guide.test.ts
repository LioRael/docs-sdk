import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { agentGuide } from "../packages/cli/src/guide.ts"
import { operations } from "../packages/cli/src/operations.ts"

test("the shipped llms.txt is exactly the guide generated from the operation registry", async () => {
  assert.equal(
    await readFile("packages/cli/llms.txt", "utf8"),
    agentGuide(),
    "Run bun run guide after changing operations.",
  )
})

test("the guide documents every operation with its MCP name, effect and inputs", () => {
  const guide = agentGuide(true)
  for (const operation of operations) {
    assert.match(
      guide,
      new RegExp(
        `### ${operation.id.replace(".", "\\.")} \\(MCP \`${operation.id.replace(".", "_")}\`\\)`,
      ),
    )
  }
  assert.ok(agentGuide().length < 1600)
  assert.doesNotMatch(agentGuide(), /### template\.apply/)
  assert.match(guide, /- `identity\.scope` \(string, required\): Path before the last slash/)
  assert.match(guide, /### template\.apply[\s\S]*?Effect `write`; changes `sources`/)
})
