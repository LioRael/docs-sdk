import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { readDevLayout, saveDevLayout } from "../packages/node/src/dev-config.ts"
import { workbenchSettings } from "@docs-sdk-dev/node/internal/site-build"
import { readPage } from "@docs-sdk-dev/core"
import {
  arrange,
  readValues,
  validateValues,
  propKey,
} from "../packages/site/assets/studio-arrangement.ts"

test("editing literal layout regions preserves shared branding and refuses computed overrides", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-layout-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const file = join(root, "docs.config.ts")
  const config = (theme: string) =>
    'import { brand } from "./brand.js"\nexport default defineConfig({site:{theme:{' +
    theme +
    "}}})\n"
  const before = '[\n    { view: "products", /* top level */ depth: 1, presentation: "tabs" },\n  ]'
  const chrome = "chrome:{regions:{primary:" + before + '},selectors:["locale"]}'
  const initial = config("...brand, " + chrome)
  await writeFile(file, initial)
  const { revision, regions } = await readDevLayout(root)
  assert.deepEqual(regions.primary, [{ view: "products", depth: 1, presentation: "tabs" }])
  const primary = [{ view: "products", depth: 1, presentation: "picker" }]
  const saved = await saveDevLayout(root, revision, { primary })
  await assert.rejects(saveDevLayout(root, revision, { primary: [] }), /changed on disk/)
  const expected = initial.replace('"tabs"', '"picker"')
  assert.equal(await readFile(file, "utf8"), expected)
  const labeled = await saveDevLayout(root, saved.revision, {
    primary: [{ ...primary[0], label: 'A "quoted" name' }],
  })
  assert.deepEqual((await readDevLayout(root)).regions.primary, [
    { ...primary[0], label: 'A "quoted" name' },
  ])
  assert.match(await readFile(file, "utf8"), /\/\* top level \*\//)
  await saveDevLayout(root, labeled.revision, { primary })
  assert.equal(await readFile(file, "utf8"), expected)
  for (const theme of [
    "...brand",
    chrome + ", ...brand",
    "...brand, " + chrome + ", ...later",
    "chrome: { ...shared }",
    "chrome: { regions: { ...links } }",
    "[unknown]: value, " + chrome,
  ]) {
    await writeFile(file, config(theme))
    await assert.rejects(readDevLayout(root), /source editor/)
    assert.equal(await readFile(file, "utf8"), config(theme))
  }
})

function settings(source: string, ext = "md") {
  const file = "content/pages/guide/start." + ext
  const model = {
    ...workbenchSettings(file, source),
    file,
    source,
    revision: "test",
    page: {
      key: "guide:start",
      route: "/guide/start/",
      title: "Start",
      file,
      identity: { scope: "guide", id: "start", dimensions: {} },
    },
  }
  const values = readValues(model)
  return {
    model,
    values,
    update: (change: Record<string, string>) => arrange(model, values, { ...values, ...change }),
  }
}

test("page controls keep the existing heading, comments, code, other YAML and CRLF bytes", () => {
  const text =
    "---\r\norder: 5  # keep\r\npresentation:\r\n    toc: false # compact\r\nother: 'abc'\r\n---\r\n#  Start ##\r\n\r\nBody\r\n"
  const { update, model } = settings(text)
  const changed = update({
    title: "New name",
    order: "7",
    description: "A: B",
    toc: "true",
    outlineActions: "false",
    hidden: "true",
  })
  assert.equal(
    changed,
    "---\r\norder: 7  # keep\r\npresentation:\r\n    outlineActions: false\r\n    toc: true # compact\r\nother: 'abc'\r\ndescription: \"A: B\"\r\nnavigation: { hidden: true }\r\n---\r\n#  New name ##\r\n\r\nBody\r\n",
  )
  assert.equal(update({}), text)
  const page = readPage("guide/start.md", changed, model.file)
  assert.equal(page.title, "New name")
  assert.equal(page.description, "A: B")
})

test("page controls produce one frontmatter map, edit flow mappings, and remove simple optional fields", () => {
  assert.match(settings("# Start\n").update({ order: "later" }), /order: "later"/)
  const created = settings("# Start\n").update({
    order: "0",
    title: "Finish",
    hidden: "false",
    toc: "true",
    outlineActions: "false",
  })
  assert.equal(
    created,
    "---\norder: 0\nnavigation: { hidden: false }\npresentation: { toc: true, outlineActions: false }\n---\n\n# Finish\n",
  )
  const original =
    "---\ntitle: 'Test'\norder: 4\ndescription: Summary\npresentation: { sidebar: guide }\n---\nBody"
  const updated = settings(original).update({
    description: "",
    order: "",
    toc: "false",
    outlineActions: "true",
    title: 'A "quote"',
  })
  assert.equal(
    updated,
    '---\ntitle: "A \\"quote\\""\npresentation: { outlineActions: true, toc: false, sidebar: guide }\n---\nBody',
  )
  assert.equal(
    settings(created).update({ hidden: "true", outlineActions: "true" }),
    created
      .replace("hidden: false", "hidden: true")
      .replace("outlineActions: false", "outlineActions: true"),
  )
  assert.equal(settings("---\n---\n# Page").update({ order: "3" }), "---\norder: 3\n---\n# Page")
})

test("resetting page overrides removes only the selected fields, including adjacent flow items", () => {
  const first = "---\norder: 7\n"
  const last = "# Kept comment\n---\n\n# Start\n"
  const defaults = first + last
  const layout = "presentation: { sidebar: guide, toc: false, outlineActions: true }\n"
  const { update } = settings(first + layout + last)
  assert.equal(
    update({ toc: "" }),
    first + "presentation: { sidebar: guide, outlineActions: true }\n" + last,
  )
  assert.equal(
    update({ toc: "", outlineActions: "" }),
    first + "presentation: { sidebar: guide }\n" + last,
  )
  assert.equal(
    update({ toc: "", sidebar: "" }),
    first + "presentation: { outlineActions: true }\n" + last,
  )
  assert.equal(update({ sidebar: "", toc: "", outlineActions: "" }), defaults)
  const simple = settings(first + "presentation: { toc: false }\n" + last)
  assert.equal(
    simple.update({ toc: "", sidebar: "false" }),
    first + "presentation: { sidebar: false }\n" + last,
  )
  const block = "presentation:\n  toc: false\n  sidebar: false\nnavigation:\n  hidden: true\n"
  const { update: reset } = settings((first + block + last).replaceAll("\n", "\r\n"))
  assert.equal(reset({ toc: "", sidebar: "", hidden: "" }), defaults.replaceAll("\n", "\r\n"))
  const kept = reset({ hidden: "", toc: "", outlineActions: "false" })
  assert.equal(
    kept,
    (first + "presentation:\n  outlineActions: false\n  sidebar: false\n" + last).replaceAll(
      "\n",
      "\r\n",
    ),
  )
  assert.equal(settings(kept).values.sidebar, "false")
})

test("page controls skip aliases, block scalars, unsupported MDX, code samples and expressions", () => {
  const original = "---\ntitle: &title Guide\ndescription: *title\n---\n# Title\n"
  const { model, update } = settings(original)
  assert.equal(model.fields.title, undefined)
  assert.equal(model.fields.description, undefined)
  assert.equal(update({ title: "Should be ignored", description: "Ignored" }), original)
  assert.equal(
    settings("---\ndescription: |\n  Multiple\n  lines\n---\n# A").model.fields.description,
    undefined,
  )
  assert.equal(settings("<Callout title={title}>Hi</Callout>", "mdx").model.components.length, 0)
  assert.equal(
    settings('~~~mdx\n<Callout title="Hello" />\n~~~\n', "mdx").model.components.length,
    0,
  )
})

test("new entries keep an indented frontmatter root and the source line endings", () => {
  const original = "---\r\n  title: Name\r\n  # Notes\r\n---\r\n\r\nPage\r\n"
  const added = settings(original).update({ order: "2", hidden: "true", toc: "false" })
  assert.equal(
    added,
    original.replace(
      "  # Notes\r\n",
      "  # Notes\r\n  order: 2\r\n  navigation: { hidden: true }\r\n  presentation: { toc: false }\r\n",
    ),
  )
  assert.equal(settings(added).values.order, "2")
  assert.equal(settings(added).values.toc, "false")
})

test("a Tab can display a new title without overwriting its selected value", () => {
  const source = '# Start\n\n<Tabs>\n<Tab value="npm">\n\nRun the command.\n\n</Tab>\n</Tabs>\n'
  const { model, values, update } = settings(source, "mdx")
  const [tab] = model.components
  assert.ok(tab)
  const key = propKey(tab, "title")
  assert.equal(values[key], "npm")
  assert.equal(validateValues(model, values).size, 0)
  assert.equal(
    update({ [key]: "npm install" }),
    source.replace("<Tab value=", '<Tab title="npm install" value='),
  )
})

test("a label inherited from Tabs.items can be left alone or overridden on a single tab", () => {
  const source =
    '# Start\n\n<Tabs items={["Install","Run"]}>\n<Tab>\n\nOne\n\n</Tab>\n<Tab>\n\nTwo\n\n</Tab>\n</Tabs>\n'
  const { model, values, update } = settings(source, "mdx")
  assert.equal(validateValues(model, { ...values, title: "New" }).size, 0)
  assert.equal(update({ title: "New" }), source.replace("# Start", "# New"))
  const tab = model.components[0]!
  assert.equal(
    update({ [propKey(tab, "title")]: "Setup" }),
    source.replace("<Tab>", '<Tab title="Setup">'),
  )
})

test("MDX property edits use the exact instance, retain quote style, and round-trip markup as text", () => {
  const original =
    "# Start\n\n<Callout type='tip' title='Hello'>\n\nHi\n\n</Callout>\n\n<Callout title=\"Hello\">\n\nOther\n\n</Callout>\n"
  const { model, update, values } = settings(original, "mdx")
  const [first, second] = model.components
  assert.ok(first && second)
  const key = propKey(second, "title")
  const title = 'A & <B> "yes"'
  const changed = update({ [key]: title, [propKey(second, "type")]: "warning" })
  assert.equal(
    changed,
    original.replace('title="Hello"', 'type="warning" title="A &amp; &lt;B> &quot;yes&quot;"'),
  )
  assert.equal(settings(changed, "mdx").values[key], title)
  assert.equal(
    update({ [propKey(first, "title")]: "It's fine" }),
    original.replace("title='Hello'", "title='It&apos;s fine'"),
  )
  assert.equal(validateValues(model, { ...values, title: "", order: "bad" }).size, 2)
})
