import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { discoverProjectResources } from "@docs-sdk-dev/core/resources"
import { createRegistry, defineExtension, selectExtension } from "@docs-sdk-dev/core/extensions"
import { capture, loadProject, project } from "../packages/node/src/project.ts"
import { buildSite } from "../packages/site/src/build.ts"
import { serveSite } from "../packages/site/src/site-server.ts"

test("project resource discovery classifies exact suffixes and preserves the selected project boundary", () => {
  const files = [
    "content/pages/guide/index.ts",
    "content/templates/intro.template.json",
    "content/pages/guide/intro.template.ts",
    "content/fixtures/danger.extension.ts",
    "content/_drafts/dev.extension.ts",
    "content/node_modules/pkg/dev.extension.ts",
    "content/guide/helpers.ts",
    "reference/catalogs/changelog.view.mts",
    "content/components/Example.component.ts",
  ]
  assert.deepEqual(
    discoverProjectResources(files).map(({ kind, id }) => [kind, id]),
    [
      ["component", "Example"],
      ["template", "guide/intro"],
      ["template", "intro"],
    ],
  )
  assert.deepEqual(
    discoverProjectResources(files, {
      roots: ["content", "reference"],
      include: ["**/*.ts", "**/*.mts"],
      exclude: ["**/*.component.ts"],
    }).map(({ kind, id }) => [kind, id]),
    [
      ["template", "guide/intro"],
      ["view", "catalogs/changelog"],
    ],
  )
})

test("extension versions, optional peers, instances and dependency cycles use the same registry", () => {
  const base = defineExtension({ id: "acme/base", version: "1.6.2" })
  const stable = defineExtension({
    id: "acme/release",
    instance: "stable",
    version: "2.0.0",
    sdk: "^0.3.0",
    requires: { "acme/base": "^1.5.0" },
    optionalRequires: { "acme/absent": "^1" },
  })
  const next = selectExtension({ ...stable, instance: "next" }, [])
  const extensions = [stable, next, base]
  assert.deepEqual(createRegistry({ extensions, sdkVersion: "0.3.0" }).ordered, [
    base,
    stable,
    next,
  ])
  assert.throws(
    () =>
      createRegistry({
        extensions,
        sdkVersion: "0.4.0",
        origins: new Map([[stable, "stable.extension.ts"]]),
      }),
    { code: "DOCS_EXTENSION_CONFLICT", location: { source: "stable.extension.ts" } },
  )
  assert.throws(() => createRegistry({ extensions: [stable] }), /Enable a compatible extension/)
  assert.throws(
    () => createRegistry({ extensions: [stable, { ...base, version: "3.0.0" }] }),
    /Enabled version is 3.0.0/,
  )
  const cyclic = defineExtension({
    id: "acme/base",
    version: "1.6.2",
    requires: { "acme/release#stable": "^2" },
  })
  assert.throws(
    () => createRegistry({ extensions: [stable, cyclic] }),
    /acme\/release#stable → acme\/base → acme\/release#stable/,
  )
})

test("colocated resources, trusted activation and imported declarations share the compilation path", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-project-resources-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const put = async (path: string, data: string) => {
    const file = join(root, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, data)
  }
  const read = async (declarationsOnly = false) => {
    const snapshot = await capture(root)
    const definition = await loadProject(root, snapshot, undefined, false, {
      declarationsOnly,
    })
    return { definition, compile: () => project(snapshot, definition).compile() }
  }
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await put("package.json", '{"type":"module"}')
  await put("content/pages/guide/index.mdx", "# Guide\n\n<Hint>Own projection.</Hint>")
  await put(
    "content/pages/guide/cms.connection.ts",
    `
    import { defineConnection } from "@docs-sdk-dev/core/authoring"
    export default defineConnection({ project: "author selected" })
  `,
  )
  await put(
    "content/pages/guide/list.source.ts",
    `
    import cms from "./cms.connection"
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource([{ id: "one", data: cms.project, title: "One" }])
  `,
  )
  await put(
    "content/pages/guide/settings.context.ts",
    `
    import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"
    const reader = defineContextKey({ id: "reader", default: "developer" })
    export default defineContext({ keys: [reader], grants: { Hint: { read: [reader.id] } } })
  `,
  )
  await put(
    "content/pages/guide/overview.ts",
    'export const meta = { title: "Overview" }; export default { markdown: "Generated overview." }',
  )
  await put(
    "content/pages/guide/help.component.ts",
    'export default { name: "Hint", markdown: ({ children }) => children }',
  )
  await put("content/fixtures/probe.extension.ts", 'throw Error("fixture executed")')
  await put(
    "content/extra/help.extension.ts",
    `
    import help from "../pages/guide/help.component"
    export default { id: "acme/help", version: "1.0.0", components: [help] }
  `,
  )
  const { definition, compile } = await read()
  assert.equal(definition.connections?.get("guide/cms")?.project, "author selected")
  assert.deepEqual(definition.site?.context?.grants.Hint?.read, ["reader"])
  assert.equal(definition.components?.length, 1)
  const documents = await compile()
  assert.deepEqual(documents.map(({ identity }) => identity.id).sort(), ["index", "overview"])
  assert.match(
    documents.find((doc) => doc.identity.id === "index")!.sections[0]!.artifacts[0]!.markdown,
    /Own projection/,
  )
  await rm(join(root, "content/extra/help.extension.ts"))
  assert.equal((await read()).definition.registry, undefined)

  // A registered provider exposes its declaration during an operation-catalog lookup.
  await put(
    "content/sources/fault.source.ts",
    'import { defineSource } from "@docs-sdk-dev/core/sources"; export default defineSource({ sourceId: "fault", load() { throw Error("producer ran") } })',
  )
  await read(true)
  await assert.rejects(read(), /producer ran/)
  await rm(join(root, "content/sources/fault.source.ts"))

  await put(
    "content/components/duplicate.component.ts",
    'export default { name: "Hint", markdown: () => "conflict" }',
  )
  await assert.rejects(
    read(),
    /Duplicate component Hint.*Previous definition: content\/components\/duplicate.component.ts/,
  )
  await rm(join(root, "content/components/duplicate.component.ts"))
  await put("content/extra/mislabeled.extension.ts", 'export default { name: "Thing" }')
  await assert.rejects(read(), {
    code: "DOCS_RESOURCE_INVALID",
    location: { source: "content/extra/mislabeled.extension.ts" },
  })
})

test("an activated extension uses the host's publication and request access policy", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/extension-access-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await mkdir(join(root, "content", "extensions"), { recursive: true })
  await writeFile(
    join(root, "docs.config.ts"),
    `
    import { defineAccess } from "@docs-sdk-dev/core/access"
    export default { access: defineAccess({
      context: request => request.headers.has("x-docs-member"),
      policies: { member: allowed => allowed },
    }) }
  `,
  )
  await writeFile(
    join(root, "content", "extensions", "member.extension.ts"),
    `
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    export default defineExtension({
      id: "acme/member", version: "1.0.0",
      pages: [{ id: "member", title: "Member guide", scope: "views", access: "member",
        parts: [{ markdown: "Extension member-only proof." }] }],
    })
  `,
  )
  await assert.rejects(buildSite(root), { code: "DOCS_ACCESS_DELIVERY" })
  await buildSite(root, { ssr: true })
  await assert.doesNotMatch(
    await readFile(join(root, "dist/site/manifest.json"), "utf8"),
    /views\/member|Member guide/,
  )
  const server = await serveSite(root, { host: "127.0.0.1", port: 0 })
  t.after(server.close)
  const url = new URL("/views/member/", server.url)
  const anonymous = await fetch(url)
  assert.equal(anonymous.status, 404)
  assert.doesNotMatch(await anonymous.text(), /Extension member-only proof/)
  const member = await fetch(url, { headers: { "x-docs-member": "test" } })
  assert.equal(member.status, 200)
  assert.match(await member.text(), /Extension member-only proof/)
})
