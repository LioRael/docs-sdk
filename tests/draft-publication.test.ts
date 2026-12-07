import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { buildSite } from "../packages/site/src/build.ts"

test("drafts stay in development across authored and generated document inputs", async (t) => {
  const base = resolve(".docs-sdk")
  await mkdir(base, { recursive: true })
  const root = await mkdtemp(join(base, "draft-publication-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  async function put(path: string, text: string) {
    const file = join(root, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, text)
  }
  await put("content/pages/guide/index.md", "# Published\n\nPublic introduction.")
  await put(
    "content/pages/guide/notes.mdx",
    '---\ndraft: true\n---\n# Markdown draft\n\nDraft markdown body.\n\n<Example ref="guide/draft-counter" />',
  )
  await put(
    "content/pages/guide/draft-counter.solid.tsx",
    "export default () => <output>OwnerDraftExampleOnly</output>",
  )
  await put(
    "content/pages/guide/structured.doc.json",
    '{"kind":"document","schemaVersion":2,"title":"JSON draft","draft":true,"blocks":[]}',
  )
  await put(
    "content/pages/guide/diagram.tsx",
    'export const meta = { title:"Native draft", draft:true }; export default () => <p>Native draft body.</p>',
  )
  await put(
    "docs.config.ts",
    `import { defineSource } from "@docs-sdk-dev/core/sources"
    import { defineCollection, defineTemplate } from "@docs-sdk-dev/core/authoring"
    const source = defineSource({ load: () => ({
      records: [
        { id:"available", title:"Generated public", data:{ message:"Visible" } },
        { id:"unreviewed", title:"Generated draft", draft:true, data:{ message:"Draft generated body" },
          assets:[{path:"resource-assets/draft-note.txt",bytes:new TextEncoder().encode("Draft-owned asset")}] },
      ],
    }) })
    const template = defineTemplate({ id:"reference", source:"docs.config.ts",
      sections: { body: ({ data }) => data.message } })
    export default { collections: [defineCollection({ id:"generated", from:source, template })] }`,
  )
  const output = join(root, "dist/site")
  const manifest = () => readFile(join(output, "manifest.json"), "utf8")
  async function textArtifacts() {
    const files = await readdir(output, { recursive: true, withFileTypes: true })
    return (
      await Promise.all(
        files
          .filter((file) => file.isFile() && /\.(?:js|html|json|jsonl|map|md)$/.test(file.name))
          .map((file) => readFile(join(file.parentPath, file.name), "utf8")),
      )
    ).join("\n")
  }
  await buildSite(root, { includeDrafts: true })
  assert.match(await manifest(), /Markdown draft/)
  assert.match(await manifest(), /Native draft/)
  assert.match(await manifest(), /JSON draft/)
  assert.match(await manifest(), /Generated draft/)
  assert.match(await textArtifacts(), /OwnerDraftExampleOnly/)
  assert.match(
    await readFile(join(root, "dist/site/resource-assets/draft-note.txt"), "utf8"),
    /Draft-owned asset/,
  )

  await buildSite(root)
  const published = await manifest()
  const declarations = await readFile(join(root, ".docs-sdk/project.d.ts"), "utf8")
  assert.match(declarations, /"guide\/index": "\/guide\/"/)
  assert.match(
    await readFile(join(root, "dist/site/guide/index/index.html"), "utf8"),
    /<meta http-equiv="refresh" content="0; url=\/guide\/">/,
  )
  assert.doesNotMatch(declarations, /guide\/notes|guide\/diagram|generated\/unreviewed/)
  assert.match(published, /Published/)
  assert.match(published, /Generated public/)
  assert.doesNotMatch(published, /Markdown draft|Native draft|JSON draft|Generated draft/)
  assert.doesNotMatch(await textArtifacts(), /OwnerDraftExampleOnly|draft-counter\.solid\.tsx/)
  for (const path of [
    "guide/notes/index.html",
    "content/guide/notes/index.md",
    "guide/diagram/index.html",
    "generated/unreviewed/index.html",
    "resource-assets/draft-note.txt",
  ])
    await assert.rejects(readFile(join(root, "dist/site", path)), { code: "ENOENT" })

  await put("content/pages/guide/use.mdx", '# Use\n\n<Include ref="guide/notes" />')
  await assert.rejects(buildSite(root), /cannot include a draft/)
  assert.equal(await manifest(), published)
})
