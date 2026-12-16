import assert from "node:assert/strict"
import test from "node:test"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { openDocumentModule, createDimensionRuntime, type Manifest } from "@docs-sdk-dev/reader"
import { digest } from "../packages/node/src/project.ts"
import { publishDocumentation } from "../packages/cli/src/dependency.ts"

test("Markdown, source views and generated editions publish their inherited context without a site adapter", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/scoped-publication-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function file(path: string, contents: string) {
    await mkdir(dirname(resolve(root, path)), { recursive: true })
    await writeFile(resolve(root, path), contents)
  }
  await file("package.json", '{"name":"scoped-publication","version":"1.0.0"}')
  await file(
    "docs.config.ts",
    `import { inlineSource } from "@docs-sdk-dev/core/sources";

    import {defineSourceView, files} from "@docs-sdk-dev/core/authoring"
    const options = {kind:"preference", values:["native","custom"], default:"custom"}
    const source = files("source/*.md")
    export default {
      dimensions: {locale:{values:["en","fr"],default:"en"}},
      scopes: {sample:{dimensions:{framework:{kind:"preference",values:["solid","vue"],default:"solid"}}}},
      views:[defineSourceView({id:"library",from:source,route:"/library/"})],
      pages:[{id:"notes",scope:"sample",title:"notes",file:"docs.config.ts",dimensionDefinitions:{style:options},parts:[{markdown:"View {{context.style}}"}]}],
      collections:[{id:"generated",scope:"sample",from: inlineSource(() => ["en","fr"].map(locale=>({
        id:"card",title:"Card",dimensions:{locale},...(locale==="en"&&{dimensionDefinitions:{style:options}}),data:{}}))),
        template:{id:"card",source:"docs.config.ts",sections:[{id:"usage",build:({context})=>({markdown:context.style+" "+context.framework+" "+context.locale})}]}}],
    }
  `,
  )
  await file(
    "content/pages/authored/@locale=en/getting-started.md",
    "---\nscope: sample\nid: button\ndimensionDefinitions:\n  style: {kind: preference, values: [compact, expanded], default: expanded}\n---\n# Button\n\n{{context.style}}",
  )
  await file(
    "content/pages/authored/@locale=fr/getting-started.mdx",
    "---\nscope: sample\nid: button\n---\n# Bouton\n\nLire les détails.",
  )
  await file(
    "source/cli.md",
    "---\nscope: commands\ndimensionDefinitions:\n  prompt: {kind: preference, values: [short, long], default: long}\n---\n# CLI\n\n{{context.prompt}}",
  )
  const release = await publishDocumentation({
    root,
    output: resolve(root, "dist/release"),
    exports: {
      card: { scope: "sample", id: "card" },
      button: { scope: "sample", id: "button" },
      view: { scope: "sample", id: "notes" },
      cli: { scope: "commands", id: "cli" },
    },
  })
  const manifest = JSON.parse(
    await readFile(resolve(release.directory, "manifest.json"), "utf8"),
  ) as Manifest
  assert.equal(manifest.documents.length, 6)
  const runtime = createDimensionRuntime(manifest)
  for (const [id, scope, key, expected] of [
    ["card", "sample", "style", "custom solid fr"],
    ["button", "sample", "style", "Lire les détails."],
    ["notes", "sample", "style", "View custom"],
    ["cli", "commands", "prompt", "long"],
  ] as const) {
    const result = runtime.inspect({ scope, id }, { requested: { locale: "fr" } })
    assert.ok(
      result.definitions.some((axis) => axis.name === key && axis.owner.kind === "document"),
    )
    assert.ok(result.document)
    assert.ok(
      (await readFile(resolve(release.directory, result.document.markdown), "utf8")).includes(
        expected,
      ),
    )
    assert.ok(!Object.hasOwn(result.document.identity.dimensions, key))
  }
  const opened = await openDocumentModule(release.inventoryRevision, release.software, {
    sha256: digest,
    readBytes: (path) => readFile(resolve(release.directory, path)),
  })
  assert.equal(opened.status, "opened")
  const selected = await opened.readExport("card", { locale: "fr", style: "native" })
  assert.ok(selected.status === "exact" && selected.kind === "markdown")
  assert.equal(selected.resolution?.resolved.style, "native")
  const evidence = await opened.evidenceFor("card", { locale: "fr" })
  assert.ok(evidence.status === "published-content")
  assert.deepEqual(evidence.identity.dimensions, { locale: "fr" })
  assert.equal(evidence.resolution?.resolved.style, "custom")
  await file(
    "content/pages/authored/@locale=fr/getting-started.mdx",
    "---\nscope: sample\nid: button\ndimensionDefinitions:\n  style: {kind: preference, values: [wrong]}\n---\n# Duplicate",
  )
  await assert.rejects(
    publishDocumentation({
      root,
      output: resolve(root, "dist/release"),
      exports: { button: { scope: "sample", id: "button" } },
    }),
    { code: "DOCS_DIMENSION_CONFLICT" },
  )
})
