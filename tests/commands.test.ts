import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { commands, operations, parseCommand, utilityCommands } from "@docs-sdk-dev/cli"

// Arguments that satisfy each command's spelling, so parsing can be checked against the table.
const samples: Record<string, string[]> = {
  "docs.build": [], "docs.validate": [], "template.inspect": ["components"], "template.plan": ["{}"], "template.apply": ["plan"],
  "docs.read": ['{"scope":"guide","id":"overview"}', "body"], "semantic.entity": ["document:guide/overview"],
  "semantic.trace": ["document:guide/overview", "{}"], "docs.search": ["query"], "docs.eval": [], "docs.impact": ["--files"],
  "contracts.check": ["--changed"], "docs.migrate": ["fumadocs"], "docs.migrate.apply": ["fumadocs", "--write", "content/migrated"],
}

test("every command in the table parses to the operation it names, and every operation has a command", () => {
  const ids = new Set(operations.map(operation => operation.id))
  for (const command of commands) {
    assert.ok(ids.has(command.operation), `${command.name} names a registered operation`)
    assert.equal(parseCommand(command.name, samples[command.operation]!)?.operation, command.operation, `docs ${command.name} ${command.arguments}`)
  }
  assert.deepEqual([...ids].filter(id => !commands.some(command => command.operation === id)), [])
  assert.equal(parseCommand("nope", []), null)
  assert.ok(utilityCommands.every(command => !commands.some(other => other.name === command.name)))
})

test("the site's CLI reference is generated from the table and the registry", async () => {
  const page = await readFile("dist/site/content/cli/docs-search/index.md", "utf8")
  assert.match(page, /docs search <query> \[context-json\]\ndocs op docs\.search '<json>'/)
  assert.match(page, /As an MCP tool: `docs_search`\./)
  assert.match(page, /\| `query` \| string \| Yes \|/)
  const read = await readFile("dist/site/cli/docs-read/index.html", "utf8")
  assert.match(read, /document:&#x3C;scope>\/&#x3C;id> is read as/, "placeholders in descriptions survive as text")
  const write = await readFile("dist/site/content/cli/docs-build/index.md", "utf8")
  assert.match(write, /An MCP server offers it only when started with `--allow read,write`\./)
  const list = await readFile("dist/site/content/cli/commands/index.md", "utf8")
  for (const command of [...commands, ...utilityCommands]) assert.ok(list.includes(`\`docs ${[command.name, command.arguments].filter(Boolean).join(" ")}\``), command.name)
})
