import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import { parseCommand } from "@docs-sdk-dev/cli"

const skillFile = (path: string) => readFile(new URL("../skills/" + path, import.meta.url), "utf8")

test("entry Skills route the task without a broken local reference", async () => {
  const skills = ["docs-sdk", "docs-site", "docs-framework", "product-docs"]
  for (const skill of skills) {
    const entry = await skillFile(skill + "/SKILL.md")
    for (const [, file, anchor] of entry.matchAll(/\]\((references\/[^)#]+)(?:#([^)]*))?\)/g)) {
      const reference = await skillFile(skill + "/" + file)
      if (anchor) {
        const headings = [...reference.matchAll(/^#+ (.+)$/gm)].map((match) =>
          match[1]!.toLowerCase().replaceAll(" ", "-"),
        )
        assert.ok(headings.includes(anchor), skill + "/" + file + "#" + anchor)
      }
    }
  }
  const sdk = await skillFile("docs-sdk/SKILL.md")
  assert.ok(sdk.indexOf("Accept: text/markdown") < sdk.indexOf("Programmatic reads"))
  const site = await skillFile("docs-site/SKILL.md")
  for (const term of [
    "Include",
    "Collections",
    "Views",
    "Templates",
    "Source adapters",
    "variant previews",
    "Context and editions",
  ])
    assert.ok(site.includes(term), term)
})

function commandArgs(line: string) {
  return Array.from(
    line.matchAll(/'([^']*)'|"([^"]*)"|([^\s]+)/g),
    ([, single, double, plain]) => (single ?? double ?? plain)!,
  )
}

test("retrieval Skill invokes a valid, bounded Context query and exact Next.js heading", async () => {
  const guide = await skillFile("docs-sdk/references/retrieval.md")
  const query = commandArgs(guide.split("\n").find((line) => line.startsWith("docs context "))!)
  const read = commandArgs(guide.split("\n").find((line) => line.startsWith("docs read "))!)
  const context = { framework: "react", integration: "next" }
  assert.deepEqual(parseCommand(query[1], query.slice(2)), {
    operation: "docs.context",
    input: { query: "render a guide on the server", context, limit: 3 },
  })
  assert.match(guide, /cite it and stop/)
  assert.deepEqual(parseCommand(read[1], read.slice(2)), {
    operation: "docs.read",
    input: {
      identity: { scope: "framework", id: "hosts", dimensions: { locale: "en" } },
      section: "body",
      heading: "quick-start",
      context,
    },
  })
})

test("the retrieval and Site Skills point to a concrete, localized Tabs contract", async () => {
  const retrieval = await skillFile("docs-sdk/references/retrieval.md")
  const site = await skillFile("docs-site/references/editions.md")
  const sdk = await skillFile("docs-sdk/SKILL.md")
  const example = retrieval.match(/\x60\x60\x60json\n({[^\n]+})\n\x60\x60\x60/)?.[1]
  assert.ok(example)
  assert.deepEqual(JSON.parse(example).context, { locale: "zh-CN" })
  for (const text of [retrieval, site]) {
    assert.match(text, /\/zh-CN\/sdk\/context\/#bound-runtime-tabs/)
    assert.match(text, /\`value\`.+\`title\`.+\`label\`/)
  }
  assert.ok(Buffer.byteLength(sdk) < 1800)
})
