import assert from "node:assert/strict"
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import test from "node:test"
import { createSemanticLoader, openPinnedReader } from "@docs-sdk-dev/reader"
import { designSystemDocs, designTokenCatalog } from "@docs-sdk-dev/core/sources"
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
  for (const name of ["content", "docs.config.ts"])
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

  assert.match(await first.site.readText("stylex/reference/index.html"), /#314d94/)
  const download = "design-tokens/tokens/"
  assert.match(await first.site.readText(download + "tokens.css"), /--color-link: #4e44a8;/)
  assert.match(await first.site.readText(download + "sample-1.svg"), /background:#4e44a8/)
  assert.match(
    await first.site.readText(download + "tokens.json"),
    /"source": "content\/sources\/site.tokens.json"/,
  )
  assert.match(await first.site.readText(html), /alt="color.link"/)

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
  assert.match(await second.site.readText(download + "tokens.css"), /--color-link: #ff0000;/)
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
    [{ group: { $extends: "{other}", a: { $type: "number", $value: 1 } } }, /group: Unknown group/],
    [
      { a: { $type: "number", $value: { nested: { $ref: "#/other" } } } },
      /a: Token pointer must target/,
    ],
    [{ a: { $extends: "{b}" }, b: { $extends: "{a}" } }, /Circular group extension/],
    [{ a: { $ref: "https://example.org/tokens" } }, /Expected a local JSON Pointer/],
    [{ a: { $ref: "#/b/$value" }, b: { $value: "{a}" } }, /Circular token alias/],
    [
      { a: { $ref: "#/b/$value/constructor", $type: "string" }, b: { $type: "other", $value: {} } },
      /Unknown JSON Pointer member/,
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

test("token discovery resolves shared aliases within each edition and isolates unsupported CSS", async () => {
  const sources = new Map<string, unknown>([
    [
      "content/sources/@scheme=dark/palette.tokens.json",
      { accent: { $type: "color", $value: "#d3e2ef" } },
    ],
    [
      "content/sources/@scheme=light/palette.tokens.json",
      { accent: { $type: "color", $value: "#234567" } },
    ],
    [
      "content/sources/layout.tokens.json",
      {
        link: { $value: "{accent}" },
        translucent: {
          $type: "color",
          $value: { colorSpace: "oklch", components: [0.65, 0.2, 120], alpha: 0.5, hex: "#88cc00" },
        },
        unsafe: { $type: "color", $value: 'red; background: url("remote")' },
        body: {
          $type: "typography",
          $value: { fontFamily: "serif", fontSize: "18px", lineHeight: 1.5, fontWeight: 600 },
        },
        shadow: {
          $type: "shadow",
          $value: { color: "{accent}", offsetX: 0, offsetY: "2px", blur: "6px" },
        },
        radius: { $type: "dimension", $value: { value: 8, unit: "px" } },
      },
    ],
  ] as const)
  const catalog = designSystemDocs()
  const files = [...sources.keys()]
  const result = await catalog.from.load({
    scope: "tokens",
    files,
    stat: async () => undefined,
    glob: (pattern) => (pattern === "**/*.tokens.json" ? files : []),
    read: async (path) => ({ text: JSON.stringify(sources.get(path)), revision: "fixture" }),
  })
  assert.equal(result.records.length, 2)
  for (const entry of result.records) {
    const mode = entry.dimensions?.scheme
    const expected = mode === "dark" ? "#d3e2ef" : "#234567"
    const token = entry.data?.tokens.find((token) => token.path === "link")
    assert.equal(token?.css, expected)
    assert.deepEqual(token?.references, ["accent"])
    assert.match(entry.data?.json ?? "", new RegExp("/scheme=" + mode + "/tokens.json$"))
    const css = entry.assets?.find((asset) => asset.path.endsWith(".css"))
    assert.ok(css)
    const styles = new TextDecoder().decode(css.bytes)
    assert.ok(styles.includes("--shadow: 0 2px 6px 0 " + expected + ";"))
    assert.ok(styles.includes("--body: 600 18px/1.5 serif;"))
    assert.ok(styles.includes("--radius: 8px;"))
    assert.ok(styles.includes("--translucent: oklch(0.65 0.2 120 / 0.5);"))
    assert.doesNotMatch(styles, /unsafe|remote/)
    assert.equal(entry.data?.tokens.find((token) => token.path === "unsafe")?.sample, undefined)
  }
})

test("token discovery reports conflicting names and equally specific edition files", async () => {
  const { from } = designSystemDocs()
  const read = async (files: string[]) =>
    from.load({
      files,
      scope: "tokens",
      glob: () => files,
      stat: async () => undefined,
      read: async () => ({
        text: '{"accent":{"$type":"color","$value":"#334455"}}',
        revision: "fixture",
      }),
    })
  await assert.rejects(read([]), { code: "DOCS_TOKEN_SOURCE", message: /No token files matched/ })
  await assert.rejects(read(["a.tokens.json", "b.tokens.json"]), {
    code: "DOCS_TOKEN_SOURCE",
    message: /Duplicate token also defined in a.tokens.json/,
    location: { source: "b.tokens.json" },
  })
  await assert.rejects(
    read(["@scheme=dark/tokens.json", "@scheme=dark/tokens/@scheme=dark/tokens.json"]),
    {
      code: "DOCS_TOKEN_SOURCE",
      message: /twice/,
    },
  )
  await assert.rejects(
    read([
      "@scheme=dark/tokens.json",
      "@locale=fr/tokens.json",
      "@scheme=dark/@locale=fr/layout.tokens.json",
    ]),
    {
      code: "DOCS_TOKEN_SOURCE",
      message: /Ambiguous token files/,
    },
  )
})

test("explicit token inputs share aliases, samples and provenance without evaluating CSS", async () => {
  const files = ["base.css", "brand.tokens.ts", "other.theme"]
  const { from } = designSystemDocs({
    include: files,
    adapter: ({ source }) =>
      source.endsWith(".theme") ? { link: { $value: "{brand}" } } : undefined,
  })
  const load = (css: string) =>
    from.load({
      files,
      scope: "tokens",
      glob: (pattern) => [pattern],
      stat: async () => undefined,
      read: async () => ({ text: css, revision: "fixture" }),
      readMetadataModule: async () => ({ brand: { $type: "color", $value: "#364859" } }),
    })
  const result = await load(
    ":root { --accent: var(--brand); --radius: 8px; --unsafe: url(https://example.test); }",
  )
  const tokens = result.records[0]!.data!.tokens
  assert.equal(tokens.find((t) => t.path === "accent")?.css, "#364859")
  assert.equal(tokens.find((t) => t.path === "link")?.source, "other.theme")
  assert.ok(tokens.find((t) => t.path === "radius")?.sample)
  assert.equal(tokens.find((t) => t.path === "unsafe")?.css, undefined)
  const compiled = await load(
    ':root, .theme {--font-family: Georgia} :root { --data: "x; --fake: red"; --space: 4px; }',
  )
  const fields = compiled.records[0]!.data!.tokens
  assert.equal(fields.find((t) => t.path === "font-family")?.type, "fontFamily")
  assert.equal(
    fields.find((t) => t.path === "fake"),
    undefined,
  )
  assert.equal(fields.find((t) => t.path === "space")?.css, "4px")
  await assert.rejects(load(":root{--a:1} @media screen {:root{--b:2}}"), /one :root block/)
  await assert.rejects(load(":root{--a:1;--a:2}"), /Duplicate CSS property/)
  await assert.rejects(load(".dark{--a:1}"), /one :root block/)
})

test("group extensions and local pointers follow inherited paths across captured files", async () => {
  const inputs = {
    "lengths.tokens.json": { $type: "dimension", gap: { $value: "14px" } },
    "numbers.tokens.json": { $type: "number", scale: { $value: 2 } },
    "overrides.tokens.json": {
      primary: { $extends: "{button}", label: { text: { $value: "#456789" } } },
      selected: { $ref: "#/primary" },
      foreground: { $ref: "#/selected/label/text/$value" },
      first: { $type: "number", $ref: "#/color~1base/$value/components/0" },
      radius: {
        $type: "dimension",
        $value: { value: { $ref: "#/size/$value/value" }, unit: "rem" },
      },
    },
    "defaults.tokens.json": {
      button: {
        $type: "color",
        label: { text: { $value: "#334455" }, hover: { $value: "#556677" } },
      },
      "color/base": {
        $type: "color",
        $value: { colorSpace: "srgb", components: [0.25, 0.1, 0.6] },
      },
      size: { $type: "dimension", $value: { value: 2, unit: "px" } },
    },
  }
  const files = Object.keys(inputs)
  const { records } = await designSystemDocs().from.load({
    scope: "tokens",
    files,
    glob: () => files,
    stat: async () => undefined,
    read: async (path) => ({
      text: JSON.stringify(inputs[path as keyof typeof inputs]),
      revision: "fixture",
    }),
  })
  const tokens = new Map(records[0]!.data!.tokens.map((t) => [t.path, t]))
  assert.equal(tokens.get("selected.label.hover")?.css, "#556677")
  assert.equal(tokens.get("foreground")?.css, "#456789")
  assert.deepEqual(tokens.get("foreground")?.references, ["selected.label.text"])
  assert.deepEqual(tokens.get("primary.label.hover")?.references, ["button.label.hover"])
  assert.equal(tokens.get("first")?.resolved, 0.25)
  assert.equal(tokens.get("scale")?.type, "number")
  assert.equal(tokens.get("gap")?.type, "dimension")
  assert.equal(tokens.get("radius")?.css, "2rem")
  assert.deepEqual(tokens.get("radius")?.references, ["size"])
})
