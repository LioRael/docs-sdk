import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { designTokenCatalog } from "../examples/tokens/src/catalog.ts"
import { impact } from "../packages/cli/src/impact.ts"
import { buildSite } from "../packages/cli/src/operations.ts"
import { digest } from "../packages/node/src/project.ts"

const source = "content/sources/site.tokens.json"
const id = (path: string) => "token:tokens/" + encodeURIComponent(path)
const valueSection = "section:tokens/reference#values"
const markdown = "content/tokens/reference/index.md"
const html = "tokens/reference/index.html"

test("a token publication preserves aliases, traces their source, and detects a dependency change", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, "tokens-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const name of ["content", "src", "docs.config.ts"])
    await cp(resolve("examples/tokens", name), resolve(root, name), { recursive: true })

  async function publish() {
    const build = await buildSite(root)
    const directory = "dist/revisions/" + build.buildRevision
    const site = await openPinnedReader(build.inventoryRevision, {
      sha256: digest,
      readBytes: (path) => readFile(resolve(root, directory, path)),
    })
    assert.ok(site.manifest.semantic)
    return {
      build,
      directory,
      site,
      semantic: createSemanticLoader(site.manifest.semantic, site.readText),
    }
  }

  const first = await publish()
  const original = await readFile(resolve(root, source), "utf8")
  const firstFact = await first.semantic.resolve(id("color.link"))
  assert.equal(firstFact.status, "exact")
  const accent = { colorSpace: "srgb", components: [0.305882, 0.266667, 0.658824], hex: "#4e44a8" }
  assert.deepEqual(firstFact.value.data, {
    path: "color.link",
    group: "color",
    type: "color",
    description: "Accent color used for links.",
    authored: "{color.accent.$root}",
    resolved: accent,
  })
  assert.deepEqual(firstFact.value.provenance, [
    { source, revision: digest(original), symbol: "color.link" },
  ])
  const border = await first.semantic.resolve(id("border.note"))
  assert.equal(border.status, "exact")
  const width = { value: 0.22, unit: "rem" }
  assert.deepEqual(border.value.data, {
    path: "border.note",
    group: "border",
    type: "border",
    description: "Accent border for a note.",
    authored: { color: "{color.accent.$root}", width, style: "solid" },
    resolved: { color: accent, width, style: "solid" },
  })
  for (const path of ["color.link", "border.note"]) {
    assert.deepEqual(
      (await first.semantic.relations(id(path), { type: "requires" })).map((item) => item.target),
      [id("color.accent.$root")],
    )
  }
  assert.deepEqual(
    (await first.semantic.relations(valueSection, { type: "derivedFrom" }))
      .map((item) => item.target)
      .sort(),
    ["border.note", "color.accent.$root", "color.link", "space.control-gap"].map(id),
  )
  assert.match(await first.site.readText(html), /<code>border\.note<\/code>/)
  assert.match(await first.site.readText(markdown), /#4e44a8.*\{color\.accent\.\$root\}/)

  await writeFile(
    resolve(root, source),
    original.replace("[0.305882, 0.266667, 0.658824]", "[1, 0, 0]").replace("#4e44a8", "#ff0000"),
  )
  const report = await impact(root, {
    against: first.directory,
    baselinePin: first.build.inventoryRevision,
  })
  assert.equal(report.mode, "semantic")
  assert.deepEqual(
    report.entities.token?.map((item) => item.variant).sort(),
    ["border.note", "color.accent.$root", "color.link"].map(id),
  )
  assert.deepEqual(
    report.documents.map((item) => item.route),
    ["/tokens/reference/"],
  )
  const second = await publish()
  assert.match(await second.site.readText(markdown), /#ff0000.*\{color\.accent\.\$root\}/)
  assert.match(await first.site.readText(markdown), /#4e44a8/)
})

test("the token recipe rejects missing, circular, mismatched and unsupported references", async () => {
  const catalog = designTokenCatalog({ scope: "tokens", source, title: "Test tokens" })
  for (const [input, message] of [
    [{ a: { $type: "number", $value: "{missing}" } }, /a: Unknown token alias/],
    [{ a: { $value: "{b}" }, b: { $value: "{a}" } }, /Circular token alias: a → b → a/],
    [
      { a: { $type: "number", $value: "{b}" }, b: { $type: "color", $value: "red" } },
      /a: Alias \{b\} has type color, expected number/,
    ],
    [
      { group: { $extends: "{other}", a: { $type: "number", $value: 1 } } },
      /group: Group extensions and JSON Pointer references are unsupported/,
    ],
    [
      { a: { $type: "number", $value: { nested: { $ref: "#/other" } } } },
      /a: JSON Pointer references are unsupported/,
    ],
  ] as const) {
    await assert.rejects(
      async () =>
        catalog.source.load({
          scope: "tokens",
          files: [source],
          glob: () => [],
          stat: async () => undefined,
          read: async () => ({ text: JSON.stringify(input), revision: "fixture" }),
        }),
      { code: "DOCS_TOKEN_SOURCE", location: { source }, message },
    )
  }
})
