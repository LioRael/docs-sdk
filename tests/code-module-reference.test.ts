import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { codeModuleCatalog } from "../examples/code-modules/src/catalog.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"

const source = "content/sources/lenso.modules.toml"

test("the Code module reference publishes real releases, target conventions and their directory evidence", async (t) => {
  const workspace = resolve(".docs-sdk")
  await mkdir(workspace, { recursive: true })
  const root = await mkdtemp(resolve(workspace, "code-modules-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["content", "src", "docs.config.ts"])
    await cp(resolve("examples/code-modules", name), resolve(root, name), { recursive: true })

  const build = await buildSite(root)
  const site = resolve(root, build.directory)
  const publication = await openPinnedReader(build.inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(resolve(site, path)),
  })
  const sourceRevision = digest(await readFile(resolve(root, source)))
  assert.deepEqual(publication.manifest.sources?.[0]?.reads, [
    { path: source, revision: sourceRevision },
  ])
  assert.deepEqual(
    publication.manifest.documents.map((document) => document.route),
    ["/code-modules/auth/", "/code-modules/files/"],
  )

  assert.ok(publication.manifest.semantic)
  const semantic = createSemanticLoader(publication.manifest.semantic, publication.readText)
  const auth = "code-module:lenso/auth"
  const release = "code-release:lenso/auth#0.4.1"
  const result = await semantic.resolve(release)
  assert.equal(result.status, "exact")
  assert.deepEqual(result.value.provenance, [
    { source, symbol: "modules.auth.releases[4]", revision: sourceRevision },
  ])
  assert.deepEqual(
    await semantic
      .relations(auth, { type: "contains" })
      .then((edges) => edges.map((edge) => edge.target)),
    [
      "code-release:lenso/auth#0.2.0",
      "code-release:lenso/auth#0.2.1",
      "code-release:lenso/auth#0.3.0",
      "code-release:lenso/auth#0.4.0",
      release,
    ],
  )
  assert.ok(
    (await semantic.relations("section:code-modules/auth#releases", { type: "derivedFrom" })).some(
      (edge) => edge.target === release,
    ),
  )
  const data = result.value.data as {
    version: string
    reference: string
    targets: { runtime: string }[]
  }
  assert.deepEqual([data.version, data.reference], ["0.4.1", "v0.4.1"])
  assert.deepEqual(
    data.targets.filter((target) => target.runtime === "node26"),
    [
      { language: "typescript", runtime: "node26", catalog: "auth.typescript.toml", when: {} },
      {
        language: "typescript",
        runtime: "node26",
        catalog: "auth.typescript.app.toml",
        when: { app_host: "lenso-http-v1" },
      },
      {
        language: "typescript",
        runtime: "node26",
        catalog: "auth.typescript.app-v2.toml",
        when: { app_host: "lenso-http-v2" },
      },
    ],
  )

  const markdown = await publication.readText("content/code-modules/auth/index.md")
  assert.ok(markdown.includes("lenso code search -- auth\nlenso code preview -- auth"))
  assert.ok(markdown.includes("lenso code preview --refresh -- auth"))
  assert.ok(markdown.includes('Requires `app_host = "lenso-http-v2"`.'))
  const html = await publication.readText("code-modules/auth/index.html")
  assert.match(html, /<code>auth\.typescript\.app-v2\.toml<\/code>/)
  assert.match(html, /<code>v0\.4\.1<\/code>/)
})

test("the Code module reader reports malformed sources and invalid target conventions", async () => {
  const { source: provider } = codeModuleCatalog({ scope: "code-modules", source })
  const text = await readFile(resolve("examples/code-modules", source), "utf8")
  for (const [input, message] of [
    ["[modules", /Invalid TOML/],
    [
      text.replace("schema_version = 1", "schema_version = 2"),
      /Expected a version 1 Code module directory/,
    ],
    [
      text.replace('when={app_host="lenso-http-v1"}', 'when={app_host=["lenso-http-v1"]}'),
      /when\.app_host: Expected a scalar project convention/,
    ],
    [text.replace('version = "0.2.1"', 'version = "0.2.0"'), /Duplicate release 0\.2\.0/],
  ] as const) {
    await assert.rejects(
      async () =>
        provider.load({
          scope: "test",
          files: [],
          glob: () => [],
          stat: async () => undefined,
          read: async () => ({ text: input, revision: "fixture" }),
        }),
      { code: "DOCS_CODE_MODULE_DIRECTORY", location: { source }, message },
    )
  }
})
