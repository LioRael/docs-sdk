import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import test from "node:test"
import { buildSemanticIndex } from "@docs-sdk-dev/core"
import { createSemanticReader } from "@docs-sdk-dev/reader"
import { capture, digest, loadProject } from "../packages/node/src/project.ts"

test("query an installed registry and a real configuration schema as independent scoped facts", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-catalog-facts-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "content"))
  const registry = "content/registry.json",
    schema = "content/changesets.schema.json"
  await cp("node_modules/@docs-sdk-dev/site/package.json", join(root, registry))
  await cp("node_modules/@changesets/config/schema.json", join(root, schema))
  await writeFile(
    join(root, "docs.config.ts"),
    `
    import { registry, configuration } from "@docs-sdk-dev/core/sources"
    import { defineCollection } from "@docs-sdk-dev/core/authoring"
    export default { collections: [
      defineCollection({ id: "components", from: registry({ source: "${registry}" }) }),
      defineCollection({ id: "changesets", from: configuration({ source: "${schema}" }) }),
    ] }
  `,
  )
  const snapshot = await capture(root)
  const facts = (await loadProject(root, snapshot)).entities!
  const reader = createSemanticReader(buildSemanticIndex([], { entities: facts, digest }).index)
  assert.equal(reader.resolve("registry:components/theme", {}).status, "exact")
  assert.equal(reader.resolve("configuration:changesets/access", {}).status, "exact")
  const theme = facts.find((item) => item.id === "registry:components/theme")!
  assert.equal((theme.data as { target: string }).target, "site/theme.tsx")
  assert.deepEqual((theme.data as { dependencies: string[] }).dependencies, ["@docs-sdk-dev/solid"])
  const access = facts.find((item) => item.id === "configuration:changesets/access")!
  const bytes = await readFile(join(root, schema))
  const original = JSON.parse(bytes.toString()) as {
    properties: Record<string, unknown>
    required?: string[]
  }
  assert.deepEqual(access.data, {
    name: "access",
    schema: original.properties.access,
    required: original.required?.includes("access") ?? false,
  })
  assert.equal(access.provenance[0]?.revision, digest(bytes))
  assert.equal(access.provenance[0]?.source, schema)
  assert.equal(
    facts.filter((item) => item.type === "configuration").length,
    Object.keys(original.properties).length,
  )
  await writeFile(join(root, schema), JSON.stringify({ properties: { missing: null } }))
  const malformed = await capture(root)
  await assert.rejects(
    () => loadProject(root, malformed),
    (error: { code: string; location: { field: string } }) =>
      error.code === "DOCS_SOURCE_INVALID" && error.location.field === "properties.missing",
  )
  await writeFile(join(root, schema), bytes)
  await writeFile(
    join(root, registry),
    JSON.stringify({
      name: "bad",
      version: "1",
      docsSdkRegistry: {
        unsafe: { source: "../theme.ts", target: "site/theme.ts" },
      },
    }),
  )
  const bad = await capture(root)
  await assert.rejects(
    () => loadProject(root, bad),
    (error: { code: string; location: { field: string } }) =>
      error.code === "DOCS_SOURCE_INVALID" && error.location.field === "docsSdkRegistry.unsafe",
  )
})
