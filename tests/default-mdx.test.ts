import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { inspectMdx } from "@docs-sdk-dev/core"
import { createReader } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/src/operations.ts"

test("default MDX code, diagram, equation, playground and API reference survive static Site and independent Reader consumption", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/mdx-defaults-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "counter.tsx"), "export default () => <button>Run counter</button>")
  await writeFile(
    join(root, "api.json"),
    JSON.stringify({
      openapi: "3.0.3",
      info: { title: "Notes", version: "1" },
      paths: {
        "/notes": {
          get: { operationId: "listNotes", responses: { "200": { description: "Notes" } } },
        },
      },
    }),
  )
  await writeFile(
    join(root, "docs.config.ts"),
    `
import {defineCollection} from "@docs-sdk-dev/core/authoring"
import {defineExample,source} from "@docs-sdk-dev/core"
import {openapi,apiTemplate} from "@docs-sdk-dev/openapi"
export default {collections:[defineCollection({id:"api",from:openapi("api.json"),template:apiTemplate()})],
examples:[defineExample({id:"counter",source:source.module("counter.tsx",{export:"default"}),markdown:"Counter fallback."})]}`,
  )
  const mdx = [
    "# Defaults",
    '<CodeBlock language="ts" code="const value = 1" />',
    "<Diff>",
    "```diff\n-old\n+new\n```",
    "</Diff>",
    '<Math code="x^2" />',
    '<Mermaid code="graph LR; A-->B" />',
    '<Playground ref="counter" />',
    '<APIReference entity="api:api/listNotes" />',
  ].join("\n\n")
  await writeFile(join(root, "content/pages/guide/defaults.mdx"), mdx)
  const site = join(root, (await buildSite(root)).directory)
  const text = (file: string) => readFile(join(site, file), "utf8")
  const reader = createReader(JSON.parse(await text("manifest.json")), text)
  const doc = await reader.read({ scope: "guide", id: "defaults" })
  assert.ok(doc)
  for (const expected of [
    "```ts",
    "const value = 1",
    "```diff",
    "-old\n+new",
    "```math",
    "x^2",
    "```mermaid",
    "A-->B",
    "Counter fallback.",
    "GET /notes",
    "/api/list-notes/",
  ])
    assert.ok(doc.markdown.includes(expected), expected)
  const html = await text("guide/defaults/index.html")
  for (const expected of ["<math", "language-mermaid", "data-docs-example", "/api/list-notes/"])
    assert.ok(html.includes(expected), expected)
  assert.equal(inspectMdx("<Math code={run()} />")[0]?.supported, false)
  assert.equal(inspectMdx('<APIReference entity="prop:wrong" />')[0]?.supported, false)
})
