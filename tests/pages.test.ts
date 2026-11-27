import test from "node:test"
import assert from "node:assert/strict"
import { discoverPages, readPage } from "@docs-sdk-dev/core"

const file = (path: string, text: string) => ({ path: `content/pages/${path}`, text })

test("a file is a page: its folder is the scope, its name the ID, its first heading the title", () => {
  const page = readPage("guide/deploy.md", "---\ndescription: \"Publish the site.\"\norder: 2\n---\n\n# Deploy the `site`\n\nServe the files.\n", "content/pages/guide/deploy.md")
  assert.deepEqual([page.scope, page.id, page.title, page.description, page.order], ["guide", "deploy", "Deploy the site", "Publish the site.", 2])
  assert.equal(page.text, "\n\n\n\n\n\n\nServe the files.\n", "frontmatter and the title are blanked line for line, so source lines still match")
  assert.deepEqual([readPage("reference/api/pets.mdx", "# Pets\n", "x").scope, readPage("guide/a.md", "---\nid: b\ntitle: Override\n---\n# A\n", "x").id],
    ["reference/api", "b"])
  assert.equal(readPage("guide/a.md", "---\ntitle: From frontmatter\n---\nNo heading.\n", "x").title, "From frontmatter")
  assert.equal(readPage("guide/a.md", "---\ndescription: \"Quote \\\" and colon: kept\"\n---\n# A\n", "x").description, "Quote \" and colon: kept")
})

test("@name=value folders give a page an edition; the other folders are its scope", () => {
  const french = readPage("cli/@version=v2/@locale=fr/install.md", "---\nid: install\n---\n# Installer\n", "x")
  assert.deepEqual([french.scope, french.id, french.dimensions, french.title], ["cli", "install", { version: "v2", locale: "fr" }, "Installer"])
  const { pages, titles } = discoverPages([
    file("cli/@version=v2/@locale=en/install.md", "# Install\n"), file("cli/@version=v2/@locale=fr/installer.md", "---\nid: install\n---\n# Installer\n"),
    file("cli/_meta.json", JSON.stringify({ title: "CLI" })), file("cli/@version=v2/@locale=fr/_meta.json", JSON.stringify({ title: "Ligne de commande" })),
  ], "content/pages")
  assert.deepEqual(pages.map(page => [page.scope, page.id, page.dimensions]),
    [["cli", "install", { version: "v2", locale: "en" }], ["cli", "install", { version: "v2", locale: "fr" }]], "one document, two editions")
  assert.equal(titles.cli, "CLI", "the shared folder's title names the scope for every edition")
  assert.equal(discoverPages([file("cli/@locale=fr/a.md", "# A\n"), file("cli/@locale=fr/_meta.json", '{"title":"Ligne de commande"}')], "content/pages").titles.cli,
    "Ligne de commande", "a folder inside edition folders names the scope when no shared one does")
  assert.throws(() => discoverPages([file("cli/@locale=fr/a.md", "# A\n"), file("cli/@locale=fr/b.md", "---\nid: a\n---\n# B\n")], "content/pages"),
    { code: "DOCS_PAGE_INVALID", message: /are both cli\/@locale=fr\/a/ }, "duplicates are per edition")
})

test("page files that cannot be a page are errors that name the file and field", () => {
  for (const [path, text, message] of [
    ["deploy.md", "# Deploy\n", /Put the page in a folder/],
    ["guide/@locale/deploy.md", "# Deploy\n", /@locale is not an edition folder/],
    ["guide/@locale=fr/@locale=de/deploy.md", "# Deploy\n", /names locale twice/],
    ["@locale=fr/deploy.md", "# Deploy\n", /Put the page in a folder/],
    ["Guide/deploy.md", "# Deploy\n", /Guide is not a valid folder or file name/],
    ["guide/deploy.md", "No heading.\n", /Start the page with a # heading/],
    ["guide/deploy.md", "---\ntags: a\n---\n# Deploy\n", /Unknown frontmatter field tags/],
    ["guide/deploy.md", "---\ntitle: A\n# Deploy\n", /not closed/],
    ["guide/deploy.md", "---\norder: soon\n---\n# Deploy\n", /order must be a number/],
  ] as const) assert.throws(() => readPage(path, text, `content/pages/${path}`), { code: "DOCS_PAGE_INVALID", message }, path)
})

test("_meta.json orders a folder and names it; other pages follow by order, then title", () => {
  const { pages, titles } = discoverPages([
    file("guide/zeta.md", "# Zeta\n"), file("guide/alpha.md", "# Alpha\n"), file("guide/late.md", "---\norder: 5\n---\n# Late\n"),
    file("guide/start.md", "# Start\n"), file("guide/_meta.json", JSON.stringify({ title: "Guides", pages: ["start", "advanced"] })),
    file("guide/advanced/one.md", "# One\n"), file("api/list.md", "# List\n"), file("notes.txt", "ignored"),
    { path: "content/other/x.md", text: "# Not under content/pages\n" },
  ], "content/pages")
  assert.deepEqual(pages.map(page => `${page.scope}/${page.id}`),
    ["api/list", "guide/start", "guide/advanced/one", "guide/alpha", "guide/zeta", "guide/late"])
  assert.deepEqual(titles, { guide: "Guides" })
  assert.equal(pages[0]!.file, "content/pages/api/list.md")
})

test("a _meta.json title may give one text per locale", () => {
  assert.deepEqual(discoverPages([file("guide/a.md", "# A\n"), file("guide/_meta.json", '{"title":{"en":" Guides ","fr":"Guides pratiques"}}')], "content/pages").titles,
    { guide: { en: "Guides", fr: "Guides pratiques" } })
  for (const title of ['{}', '{"en":""}', '{"en":3}', '["Guides"]', '{"e n":"Guides"}'])
    assert.throws(() => discoverPages([file("guide/a.md", "# A\n"), file("guide/_meta.json", `{"title":${title}}`)], "content/pages"),
      { code: "DOCS_PAGE_INVALID", message: /text per locale/ }, title)
})

test("discovery refuses duplicate IDs and _meta.json mistakes", () => {
  assert.throws(() => discoverPages([file("guide/a.md", "# A\n"), file("guide/b.md", "---\nid: a\n---\n# B\n")], "content/pages"),
    { code: "DOCS_PAGE_INVALID", message: /are both guide\/a/ })
  assert.throws(() => discoverPages([file("guide/a.md", "# A\n"), file("guide/_meta.json", '{"pages":["missing"]}')], "content/pages"),
    { code: "DOCS_PAGE_INVALID", message: /lists missing/ })
  assert.throws(() => discoverPages([file("guide/a.md", "# A\n"), file("guide/_meta.json", '{"order":[]}')], "content/pages"),
    { code: "DOCS_PAGE_INVALID", message: /Unknown _meta\.json field order/ })
  assert.throws(() => discoverPages([file("guide/a.md", "# A\n"), file("empty/_meta.json", '{"title":"Empty"}')], "content/pages"),
    { code: "DOCS_PAGE_INVALID", message: /without pages/ })
})
