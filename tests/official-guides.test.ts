import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import test from "node:test"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"
import { documentMarkdown } from "@docs-sdk-dev/core"
import { openPinnedReader } from "@docs-sdk-dev/reader"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"
import { capture, loadProject, project } from "@docs-sdk-dev/node"
import frameworkValues from "../apps/web/content/pages/framework/value.js"
import { interpolateValues } from "../packages/core/src/values.js"

const guides = resolve("apps/web/content/pages")

async function snippets(path: string, section?: string) {
  const markdown = await readFile(join(guides, path), "utf8")
  const source = section
    ? markdown.split(/^## /m).find((body) => body.split("\n")[0]?.endsWith(`[#${section}]`))!
    : markdown
  assert.ok(source, section)
  const blocks = [...source.matchAll(/^```(?:ts|js)[^\n]*\n([\s\S]*?)^\`\`\`$/gm)].map(
    (match) => match[1]!,
  )
  assert.ok(blocks.length, path)
  return blocks
}

test("official SDK guide examples produce real authored and generated documents", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const directory = await mkdtemp(resolve(".docs-sdk/official-guide-"))
  t.after(() => rm(directory, { recursive: true, force: true }))

  async function put(path: string, body: string) {
    const file = join(directory, path)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, body)
    return file
  }

  const [content] = await snippets("sdk/content-model.md")
  const [collection] = await snippets("sdk/composition.md")
  await Promise.all([
    put("content/pages/operations/retention.ts", content!),
    put("content/catalog/catalog.collection.ts", collection!),
    put("content/catalog/notes/retention.txt", "Retain seven daily backups."),
    put("package.json", '{"private":true,"type":"module"}'),
  ])

  const snapshot = await capture(directory)
  const compiled = await project(snapshot, await loadProject(directory, snapshot)).compile()
  const retention = compiled.find(
    (document) => document.identity.scope === "operations" && document.identity.id === "retention",
  )
  assert.ok(retention)
  assert.match(documentMarkdown(retention), /retention_days=7/)
  const generated = compiled.find((document) => document.sections.some(({ id }) => id === "notes"))
  assert.ok(generated)
  assert.match(documentMarkdown(generated), /Retain seven daily backups/)
})

test("the official schema and agent skill publication examples build verbatim", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const directory = await mkdtemp(resolve(".docs-sdk/official-publication-guide-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const config = join(directory, "docs.config.ts")

  await cp("tests/fixtures/api-sources", join(directory, "api"), { recursive: true })
  const [schemas] = await snippets("sdk/sources.md", "schema-sources")
  await writeFile(config, schemas!)
  const snapshot = await capture(directory)
  const definition = await loadProject(directory, snapshot)
  const documents = await project(snapshot, definition).compile()
  assert.ok(documents.some((document) => document.route === "/events/channel-light-measured/"))
  assert.ok(definition.entities?.some(({ id }) => id === "field:store/Customer#orders"))

  const [skill] = await snippets("sdk/publication.md", "publish-a-skill")
  await writeFile(config, skill!)
  await writeFile(
    join(directory, "package.json"),
    JSON.stringify({
      name: "use-garden",
      version: "1.0.0",
      type: "module",
    }),
  )
  const guide = join(directory, "content/pages/guide")
  await mkdir(guide, { recursive: true })
  await writeFile(join(guide, "water.md"), "# Water\n\nWater when dry.\n")
  const build = await buildSite(directory)
  const pinned = await openPinnedReader(build.inventoryRevision, {
    readBytes: (path) => readFile(resolve(directory, build.directory, path)),
    sha256: digest,
  })
  const prefix = "delivery/skills/garden-guide/"
  const reference = await pinned.readText(prefix + "references/watering.md")
  assert.match(reference, /Water when dry/)
  const receipt = JSON.parse(await pinned.readText(prefix + "receipt.json")) as {
    references: { sha256: string }[]
  }
  assert.equal(receipt.references[0].sha256, digest(reference))
})

test("the official editor example commits a draft and publishes the selected revision", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const directory = await mkdtemp(resolve(".docs-sdk/official-edit-guide-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const [editor] = await snippets("sdk/reader-storage.md", "edit-drafts")
  const fixture = join(directory, "edit.mts")
  await writeFile(fixture, editor + "\nexport { store, draft }\n")
  const { store, draft } = (await import(pathToFileURL(fixture).href)) as {
    store: { readPublished(id: string): Promise<unknown> }
    draft: { id: string; value: unknown }
  }
  assert.deepEqual(draft.value, { format: "markdown", source: "Sixty days." })
  assert.deepEqual(await store.readPublished(draft.id), draft)
})

test("the published portable compiler recipe runs with Core and Reader only", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const directory = await mkdtemp(resolve(".docs-sdk/official-portable-guide-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const [producer] = await snippets("sdk/publication.md", "compile-a-portable-publication")
  await writeFile(join(directory, "publish.mjs"), producer!)
  await writeFile(join(directory, "install.md"), "Install the tools before starting.\n")
  const output = await promisify(execFile)(
    process.execPath,
    ["publish.mjs", "@docs-sdk-dev/reader"],
    { cwd: directory },
  )
  const inventory = await readFile(join(directory, "dist/portable/artifacts.json"))
  assert.match(output.stdout, /Install the tools before starting/)
  const revision = digest(inventory)
  assert.ok(output.stdout.startsWith(revision + " "))
  const { reader, manifest } = await openPinnedReader(revision, {
    readBytes: (path) => readFile(join(directory, "dist/portable", path)),
    sha256: digest,
  })
  const [page] = manifest.documents
  const [body] = page!.sections
  await writeFile(join(directory, "dist/portable", body!.markdown), "changed")
  await assert.rejects(reader.read(page!.identity, body!.id), { code: "DOCS_ARTIFACT_INTEGRITY" })
})

test("published extension examples accept the installed Core in both locales", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/official-extension-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const examples: string[] = []
  for (const locale of ["", "@locale=zh-CN/"]) {
    const source = await readFile(join(guides, "framework", locale, "extensions.md"), "utf8")
    const code = [...source.matchAll(/^\`\`\`ts docs-values\n([\s\S]*?)^\`\`\`$/gm)].map((match) =>
      interpolateValues(match[1]!, ({ key }) => {
        assert.equal(key, "docsCoreRange")
        return frameworkValues.docsCoreRange
      }),
    )
    assert.equal(code.length, 2)
    for (const snippet of code)
      assert.ok(snippet.includes('sdk: "' + frameworkValues.docsCoreRange + '"'))
    if (locale) assert.deepEqual(code, examples)
    else examples.push(...code)
  }
  await mkdir(join(root, "content/extensions"), { recursive: true })
  await writeFile(join(root, "content/extensions/support.extension.ts"), examples[0]!)
  await writeFile(join(root, "content/index.md"), "# Support")
  const model = await capture(root)
  const definition = await loadProject(root, model)
  const docs = await project(model, definition).compile()
  assert.ok(docs.some((page) => page.title === "Support"))
})
