import assert from "node:assert/strict"
import { cp, mkdtemp, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { buildSemanticIndex } from "@docs-sdk-dev/core"
import { asyncapi } from "@docs-sdk-dev/openapi/asyncapi"
import { graphql } from "@docs-sdk-dev/openapi/graphql"
import { capture, digest, loadProject, project } from "../packages/node/src/project.ts"

test("upstream Store and Streetlights inputs compile through public config into queryable facts and references", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-schema-sources-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await cp("tests/fixtures/api-sources", join(root, "api"), { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    `
import { defineCollection } from "@docs-sdk-dev/core/authoring"
import { asyncapi, schemaReferenceTemplate } from "@docs-sdk-dev/openapi/asyncapi"
import { graphql } from "@docs-sdk-dev/openapi/graphql"
export default { collections: [
  defineCollection({ id: "events", from: asyncapi("api/streetlights.yaml"), template: schemaReferenceTemplate() }),
  defineCollection({ id: "store", from: graphql("api/store.graphql") }),
] }
`,
  )
  const snapshot = await capture(root),
    definition = await loadProject(root, snapshot)
  const docs = await project(snapshot, definition).compile()
  assert.deepEqual(
    docs.map((page) => page.route).sort(),
    [
      "channel-light-measured",
      "operation-receive-light-measurement",
      "operation-send-light-measurement",
      "specification",
    ].map((id) => "/events/" + id + "/"),
  )
  assert.match(
    docs.find((page) => page.identity.id === "channel-light-measured")!.sections[0]!.artifacts[0]!
      .markdown,
    /Light intensity in lumens/,
  )
  const send = docs
    .flatMap((page) => page.entities ?? [])
    .find((e) => e.id === "api:events/operation-send-light-measurement")!
  assert.deepEqual(send.relations, [
    { type: "references", target: "schema:events/channel-light-measured" },
  ])
  assert.ok(send.provenance[0]!.range!.start > 60)
  const facts = definition.entities!
  const orders = facts.find((e) => e.id === "field:store/Customer#orders")!
  assert.equal((orders.data as { type: string }).type, "[Order!]!")
  assert.deepEqual(orders.relations?.map((e) => e.target).sort(), [
    "schema:store/Order",
    "schema:store/OrderStatus",
  ])
  assert.ok(facts.some((e) => e.id === "schema:store/directive/auth"))
  assert.match(
    (facts.find((e) => e.id === "schema:store/OrderStatus")!.data as { definition: string })
      .definition,
    /@deprecated/,
  )
  const assembled = buildSemanticIndex(docs, { entities: facts, digest })
  assert.deepEqual(assembled.diagnostics, [])
})

test("malformed schemas produce located diagnostics without executing operations or fetching remote references", async () => {
  function ctx(text: string) {
    return {
      scope: "api",
      read: async () => ({ text, revision: digest(text) }),
      files: [],
      glob: () => [],
      stat: async () => undefined,
    }
  }
  await assert.rejects(graphql("schema.graphql").load(ctx("query Leak { users }")), {
    code: "DOCS_GRAPHQL_SCHEMA",
    location: { source: "schema.graphql", line: 1 },
  })
  await assert.rejects(
    asyncapi("schema.yaml").load(
      ctx(
        "asyncapi: 3.0.0\ninfo: {title: E, version: '1'}\noperations:\n  op:\n    action: send\n    channel: {$ref: 'https://example.invalid/channel'}",
      ),
    ),
    {
      code: "DOCS_ASYNCAPI_SCHEMA",
      location: { source: "schema.yaml", field: "operations.op.channel" },
    },
  )
})

test("source collections extract Lenso Storybook and design token facts with upstream identities", async () => {
  const { storybook, designTokens } = await import("@docs-sdk-dev/core/sources")
  const { readFile } = await import("node:fs/promises")
  const read = async (source: string) => {
    const text = await readFile(source, "utf8")
    return { text, revision: digest(text) }
  }
  const ctx = { read, scope: "lenso", files: [], glob: () => [], stat: async () => undefined }
  const { records: stories } = await storybook({
    index: "examples/storybook/content/sources/storybook-index.json",
  }).load(ctx)
  const { records: tokens } = await designTokens({
    source: "examples/tokens/content/sources/site.tokens.json",
  }).load(ctx)
  assert.equal(stories.length, 3)
  const story = stories.find((record) => record.data?.id.endsWith("--default"))!
  assert.equal(story.entities?.[0]!.id, "storybook:lenso/components-overlays-alertdialog--default")
  assert.ok(Array.isArray((story.data as { tags?: string[] }).tags))
  const border = tokens.find((record) => record.data?.path === "border.note")!
  assert.ok(border.entities?.[0]?.relations?.some((relation) => relation.type === "requires"))
  assert.equal(
    border.provenance?.[0]?.revision,
    (await read("examples/tokens/content/sources/site.tokens.json")).revision,
  )
})
