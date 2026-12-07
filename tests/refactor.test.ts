import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join, dirname } from "node:path"
import test, { type TestContext } from "node:test"
import { fileURLToPath } from "node:url"
import { compileWebPublication } from "@docs-sdk-dev/node/internal/web-build"
import { applyRefactor, previewRefactor, revertRefactor } from "../packages/cli/src/refactor.js"

const workspace = dirname(dirname(fileURLToPath(import.meta.url)))
async function fixture(t: TestContext, files: Record<string, string>) {
  const dir = join(workspace, ".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(join(dir, "test-refactor-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const [file, contents] of Object.entries(files)) {
    const path = join(root, file)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, contents)
  }
  return root
}

test("document move explains precise link edits and preserves identity", async (t) => {
  const root = await fixture(t, {
    "content/guide/install.md":
      "# Install\n\n## Details\n\n[Setup](./setup.md)\n\n![Flow](./flow%20diagram.svg)\n\n[Checklist](./checklist.txt?print=1)\n",
    "content/guide/flow diagram.svg":
      '<svg xmlns="http://www.w3.org/2000/svg"><title>Flow</title></svg>',
    "content/guide/checklist.txt": "Connect the receiver.",
    "content/guide/setup.md":
      "# Setup\n\n[Install](./install.md?mode=auto#details)\n\n`[Install](./install.md)`\n",
    "content/guide/_meta.json": '{"pages":["install","setup"]}\n',
    "content/guide/install.meta.json": '{"description":"Installation notes."}',
    "content/guide/install.render.tsx":
      'import { label } from "./_label.js"; export default (props) => <section aria-label={label}>{props.children}</section>',
    "content/guide/_label.ts": 'export const label = "Instructions"',
  })
  const cover = await readFile(join(workspace, "apps/web/content/og.png"))
  await writeFile(join(root, "content/guide/install.og.png"), cover)
  const request = { kind: "document", from: "/guide/install/", to: "get-started/install" } as const
  const preview = await previewRefactor(root, request)
  assert.deepEqual(preview.routes, [
    {
      identity: "document:guide/install",
      before: "/guide/install/",
      after: "/get-started/install/",
    },
  ])
  assert.deepEqual(preview.redirects, [])
  assert.deepEqual(preview.findings, [])
  assert.equal(
    preview.files.find(({ file }) => file === "content/get-started/install.meta.json")?.after,
    '{"description":"Installation notes."}',
  )
  assert.match(
    preview.files.find(({ file }) => file === "content/get-started/install.render.tsx")!.after!,
    /from "\.\.\/guide\/_label\.js"/,
  )
  assert.match(
    preview.files.find((entry) => entry.file === "content/get-started/install.md")!.after!,
    /\[Setup\]\(\/guide\/setup\/\)/,
  )
  const relocated = preview.files.find(
    ({ file }) => file === "content/get-started/install.md",
  )?.after
  assert.match(relocated!, /!\[Flow\]\(\.\.\/guide\/flow%20diagram\.svg\)/)
  assert.match(relocated!, /\[Checklist\]\(\.\.\/guide\/checklist\.txt\?print=1\)/)
  assert.match(
    preview.files.find((entry) => entry.file === "content/guide/setup.md")!.after!,
    /\[Install\]\(\/get-started\/install\/\?mode=auto#details\)/,
  )
  assert.match(
    preview.files.find((entry) => entry.file === "content/guide/setup.md")!.after!,
    /`\[Install\]\(\.\/install\.md\)`/,
  )
  assert.equal(
    (await applyRefactor(root, { ...request, review: preview.review })).status,
    "applied",
  )
  assert.equal(
    (await applyRefactor(root, { ...request, review: preview.review })).status,
    "already_current",
  )
  await assert.rejects(applyRefactor(root, { ...request, to: "another", review: preview.review }), {
    code: "DOCS_PLAN_STALE",
  })
  await assert.rejects(readFile(join(root, "content/guide/install.md")))
  assert.deepEqual(await readFile(join(root, "content/get-started/install.og.png")), cover)
  await assert.rejects(readFile(join(root, "content/guide/install.og.png")), { code: "ENOENT" })
  assert.equal((await revertRefactor(root, preview.review)).status, "reverted")
  assert.deepEqual(await readFile(join(root, "content/guide/install.og.png")), cover)
  await assert.rejects(readFile(join(root, "content/get-started/install.og.png")), {
    code: "ENOENT",
  })
  assert.match(
    await readFile(join(root, "content/guide/install.md"), "utf8"),
    /\[Setup\]\(\.\/setup\.md\)/,
  )
  assert.equal(
    (await applyRefactor(root, { ...request, review: preview.review })).status,
    "applied",
  )
})

test("a reviewed refactor resumes partial writes after checking the original snapshot", async (t) => {
  const root = await fixture(t, {
    "content/guide/install.md": "# Install",
    "content/guide/setup.md": "# Setup\n\n[Install](./install.md)\n",
    "content/guide/limits.md": "# Limits",
  })
  const request = { kind: "document", from: "/guide/install/", to: "start/install" } as const
  const { review, snapshot, files } = await previewRefactor(root, request)
  const journal = join(root, ".docs-sdk/refactors", review + ".json")
  await mkdir(dirname(journal), { recursive: true })
  await writeFile(journal, JSON.stringify({ review, snapshot, files, state: "pending" }))
  const inserted = files.find(({ before, after }) => before === null && after !== null)!
  const destination = join(root, inserted.file)
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, inserted.after!)
  await writeFile(join(root, "content/guide/limits.md"), "# Concurrent change")
  await assert.rejects(applyRefactor(root, { ...request, review, expectedSnapshot: snapshot }), {
    code: "DOCS_PLAN_STALE",
  })
  await readFile(join(root, "content/guide/install.md"), "utf8")
  await writeFile(join(root, "content/guide/limits.md"), "# Limits")
  assert.equal(
    (await applyRefactor(root, { ...request, review, expectedSnapshot: snapshot })).status,
    "applied",
  )
  assert.equal(JSON.parse(await readFile(journal, "utf8")).state, "applied")
  assert.equal((await applyRefactor(root, { ...request, review })).status, "already_current")
  await assert.rejects(readFile(join(root, "content/guide/install.md")), { code: "ENOENT" })
})

test("moved MDX rebases literal source blocks and composed document references", async (t) => {
  const root = await fixture(t, {
    "content/guide/install.mdx": `# Install\n\n<CodeBlock src='./receiver.ts' region="setup" />\n\n<Include src="./shared.md" />\n`,
    "content/guide/shared.md": "# Shared instructions\n\nTurn on the receiver.\n",
    "content/guide/receiver.ts": "// #region setup\nconst receiver = true\n// #endregion\n",
    "content/index.mdx": `# Home\n\n<Include src="./guide/install.mdx" />\n`,
  })
  const request = { kind: "document", from: "/guide/install/", to: "start/install" } as const
  const preview = await previewRefactor(root, request)
  assert.deepEqual(preview.findings, [])
  const relocated = preview.files.find(({ file }) => file === "content/start/install.mdx")?.after
  assert.match(relocated!, /src='\.\.\/guide\/receiver\.ts'/)
  assert.match(relocated!, /src="\.\.\/guide\/shared\.md"/)
  assert.match(
    preview.files.find(({ file }) => file === "content/index.mdx")!.after!,
    /src="\.\/start\/install\.mdx"/,
  )
  assert.equal(
    (await applyRefactor(root, { ...request, review: preview.review })).status,
    "applied",
  )
  assert.equal((await revertRefactor(root, preview.review)).status, "reverted")
})

test("a named section companion follows its document and retains its authoring origin", async (t) => {
  const root = await fixture(t, {
    "content/guide/template.ts": `
      import { defineTemplate } from "@docs-sdk-dev/core/authoring"
      export default defineTemplate({ sections: { setup: "Default steps." } })
    `,
    "content/guide/start.md": "# Start\n\nBegin here.\n",
    "content/guide/start.setup.section.mdx": "Use [the checklist](./checklist.txt).\n",
    "content/guide/checklist.txt": "Connect the receiver.",
  })
  const publication = await compileWebPublication(root)
  const documents = publication.documents
  assert.equal(documents.length, 1)
  const setup = documents[0]!.sections.find(({ id }) => id === "setup")!
  assert.match(setup.artifacts[0]!.markdown, /the checklist/)
  assert.doesNotMatch(setup.artifacts[0]!.markdown, /Default steps/)
  assert.ok(
    setup.artifacts[0]!.provenance.some(
      ({ source }) => source === "content/guide/start.setup.section.mdx",
    ),
  )
  const request = { kind: "document", from: "/guide/start/", to: "guide/recovery" } as const
  const preview = await previewRefactor(root, request)
  assert.equal(
    preview.files.find(({ file }) => file === "content/guide/recovery.setup.section.mdx")?.after,
    "Use [the checklist](./checklist.txt).\n",
  )
  assert.equal(
    (await applyRefactor(root, { ...request, review: preview.review })).status,
    "applied",
  )
  assert.equal((await compileWebPublication(root)).documents[0]!.route, "/guide/recovery/")
  assert.equal((await revertRefactor(root, preview.review)).status, "reverted")
  await writeFile(join(root, "content/guide/start.setup.section.md"), "Competing content.")
  await assert.rejects(compileWebPublication(root), { code: "DOCS_RESOURCE_CONFLICT" })
})

test("a changed project rejects a reviewed move before editing", async (t) => {
  const root = await fixture(t, { "content/guide.md": "# Guide\n" })
  const request = { kind: "document", from: "/guide/", to: "intro" } as const
  const preview = await previewRefactor(root, request)
  await writeFile(join(root, "content/guide.md"), "# Updated\n")
  await assert.rejects(applyRefactor(root, { ...request, review: preview.review }), {
    code: "DOCS_PLAN_STALE",
  })
  assert.equal(await readFile(join(root, "content/guide.md"), "utf8"), "# Updated\n")
})

test("legacy content placement can retain its ID and optionally emit a redirect", async (t) => {
  const root = await fixture(t, { "content/pages/guide/install.md": "# Install\n" })
  const request = {
    kind: "document",
    from: "/guide/install/",
    to: "get-started/setup",
    redirect: true,
  } as const
  const preview = await previewRefactor(root, request)
  assert.deepEqual(preview.redirects, [{ from: "/guide/install/", to: "/get-started/setup/" }])
  assert.ok(
    preview.files.some((entry) => /^content\/extensions\/move-.*\.extension\.ts$/.test(entry.file)),
  )
})

test("resource and context renames edit authored declarations and references", async (t) => {
  const root = await fixture(t, {
    "content/templates/reading.template.ts":
      'import { defineTemplate } from "@docs-sdk-dev/core/authoring"\nexport default defineTemplate({ id: "reading", sections: [] })\n',
    "content/contexts/reader.context.ts":
      'import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"\nexport const choice = defineContextKey({ id: "choice", default: "morning" })\nexport default defineContext({ keys: [choice], grants: { Tabs: { read: ["choice"] } } })\n',
    "content/views/featured.view.ts":
      'import { defineSourceView, files } from "@docs-sdk-dev/core/authoring"\nexport default defineSourceView({ id: "featured", from: files("content/handbook/*.md") })\n',
    "content/views/catalog.view.ts":
      'import { defineDocumentView, query } from "@docs-sdk-dev/core/authoring"\nexport default defineDocumentView({ id: "catalog", from: query.documents({ scope: "guide" }), route: "/catalog/" })\n',
    "content/handbook/start.md": "# Start\n",
    "content/_meta.json":
      '{"defaults":{"context":{"values":{"choice":"morning"},"locked":["choice"]}}}\n',
    "content/today.md": "---\ntemplate: reading\n---\n# Today\n\n{{context.choice}}\n",
  })
  const template = await previewRefactor(root, {
    kind: "resource",
    from: "template:reading",
    to: "daily",
  })
  assert.match(
    template.files.find((entry) => entry.file === "content/today.md")!.after!,
    /template: daily/,
  )
  const context = await previewRefactor(root, {
    kind: "context",
    from: "choice",
    to: "choice-time",
  })
  assert.match(
    context.files.find((entry) => entry.file === "content/today.md")!.after!,
    /\{\{context\.choice-time\}\}/,
  )
  assert.match(
    context.files.find((entry) => entry.file === "content/_meta.json")!.after!,
    /"values":\{"choice-time":"morning"\},"locked":\["choice-time"\]/,
  )
  assert.match(
    context.files.find((entry) => entry.file.endsWith(".context.ts"))!.after!,
    /read: \["choice-time"\]/,
  )
  for (const name of ["featured", "catalog"]) {
    const view = await previewRefactor(root, {
      kind: "resource",
      from: "view:" + name,
      to: "recent",
    })
    assert.match(
      view.files.find(({ file }) => file.endsWith(name + ".view.ts"))!.after!,
      /id: "recent"/,
    )
  }
})

test("dimension rename changes declared values, edition folders, and inbound links", async (t) => {
  const root = await fixture(t, {
    "docs.config.ts":
      'import { defineDimensions } from "@docs-sdk-dev/core"\nexport default { dimensions: defineDimensions({ locale: { values: ["en", "fr"], default: "en" } }) }\n',
    "content/guide/@locale=en/install.md": "# Install\n",
    "content/guide/@locale=fr/install.md": "# Installer\n",
    "content/index.md": "# Home\n\n[French](./guide/@locale=fr/install.md)\n",
  })
  const preview = await previewRefactor(root, {
    kind: "dimension",
    dimension: "locale",
    from: "fr",
    to: "fr-ca",
  })
  assert.ok(preview.files.some((entry) => entry.file.includes("@locale=fr-ca/install.md")))
  assert.match(
    preview.files.find((entry) => entry.file === "content/index.md")!.after!,
    /\/locale\/fr-ca\//,
  )
})

test("moving a page updates metadata navigation URLs and validates the candidate publication", async (t) => {
  const root = await fixture(t, {
    "content/guide/install.md": "# Install\n\n## Configure it\n",
    "content/guide/overview.md": "# Overview\n",
    "content/guide/_meta.ts": `
      import { defineMeta, nav as navigation } from "@docs-sdk-dev/site/config"
      export default defineMeta({
        pages: ["install", navigation.group("Setup", [
          navigation.link("Configure", "/guide/install/#configure-it"),
          navigation.document("guide/install"),
        ]), navigation.auto()],
      })
    `,
    "content/reference/index.md": "# Reference",
    "content/reference/_meta.json": JSON.stringify({
      pages: [
        { kind: "link", href: "/guide/install/", label: "Install instructions" },
        { kind: "auto" },
      ],
    }),
  })
  const preview = await previewRefactor(root, {
    kind: "document",
    from: "/guide/install/",
    to: "guide/start",
  })
  const navigation = preview.files.find((file) => file.file === "content/guide/_meta.ts")!.after!
  const reference = preview.files.find(
    (file) => file.file === "content/reference/_meta.json",
  )!.after!
  assert.match(navigation, /pages: \["start"/)
  assert.match(navigation, /navigation.link\("Configure", "\/guide\/start\/#configure-it"\)/)
  assert.match(navigation, /navigation.document\("guide\/install"\)/)
  assert.match(reference, /"href":"\/guide\/start\/"/)
  assert.deepEqual(preview.findings, [])
  await applyRefactor(root, {
    kind: "document",
    from: "/guide/install/",
    to: "guide/start",
    review: preview.review,
  })
  assert.equal(
    (
      await previewRefactor(root, {
        kind: "document",
        from: "/guide/start/",
        to: "reference/start",
      })
    ).routes[0]?.after,
    "/reference/start/",
  )
})

test("moving a page updates typed navigation with auto entries and preserves nearby comments", async (t) => {
  const root = await fixture(t, {
    "content/guide/install.md": "# Install\n",
    "content/guide/setup.md": "# Setup\n",
    "content/guide/_meta.ts": [
      'import { defineMeta, nav } from "@docs-sdk-dev/site/config"',
      "export default defineMeta({",
      '  pages: ["install", nav.auto({ sort: "title" }), /* keep */ "setup"],',
      "})",
      "",
    ].join("\n"),
  })
  const preview = await previewRefactor(root, {
    kind: "document",
    from: "/guide/install/",
    to: "guide/start",
  })
  const navigation = preview.files.find((file) => file.file === "content/guide/_meta.ts")!.after!
  assert.match(navigation, /"start", nav\.auto\(\{ sort: "title" \}\), \/\* keep \*\/ "setup"/)
  assert.deepEqual(preview.findings, [])
})

test("access from a folder cannot be removed by moving its document", async (t) => {
  const root = await fixture(t, {
    "docs.config.ts":
      'import { defineAccess } from "@docs-sdk-dev/core/access"\nexport default { access: defineAccess({ context: () => ({}), policies: { internal: () => true } }) }\n',
    "content/private/_meta.json": '{"defaults":{"access":"internal"}}\n',
    "content/private/one.md": "# One\n",
    "content/private/two.md": "# Two\n",
  })
  const move = await previewRefactor(root, {
    kind: "document",
    from: "/private/one/",
    to: "public/one",
  })
  assert.deepEqual(
    move.routes.map(({ after }) => after),
    ["/public/one/"],
  )
  assert.match(
    move.files.find((file) => file.file === "content/public/one.md")!.after!,
    /scope: "private"/,
  )
  await assert.rejects(
    previewRefactor(root, {
      kind: "document",
      from: "/private/one/",
      to: "private/renamed",
      redirect: true,
    }),
    { code: "DOCS_REFACTOR_ACCESS" },
  )
})

test("undo refuses changed file bytes before restoring any other files", async (t) => {
  const root = await fixture(t, {
    "content/first.md": "# First\n",
    "content/second.md": "# Second\n\n[First](/first/)\n",
  })
  const input = { kind: "document", from: "/first/", to: "moved" } as const
  const preview = await previewRefactor(root, input)
  await applyRefactor(root, { ...input, review: preview.review })
  await writeFile(join(root, "content/moved.md"), "# Edited after the move\n")
  await assert.rejects(revertRefactor(root, preview.review), { code: "DOCS_WRITE_CONFLICT" })
  assert.match(await readFile(join(root, "content/second.md"), "utf8"), /\(\/moved\/\)/)
})

test("moves update structured links and declared redirects through their literal sites", async (t) => {
  const root = await fixture(t, {
    "docs.config.ts":
      'export default { redirects: [{ from: "/old/", to: "/guide/?keep=true#details" }] }\n',
    "content/guide.md": "# Guide\n\n## Details\n",
    "content/json.doc.json": JSON.stringify({
      schemaVersion: 1,
      kind: "document",
      title: "JSON",
      blocks: [
        {
          type: "paragraph",
          children: [
            {
              type: "link",
              url: "./guide.md#details",
              children: [{ type: "text", value: "Guide" }],
            },
          ],
        },
      ],
    }),
    "content/one.ts": [
      'import { content } from "@docs-sdk-dev/core/content"',
      'export default content.paragraph(content.link("/guide/#details", "Guide"))',
    ].join("\n"),
  })
  const preview = await previewRefactor(root, { kind: "document", from: "/guide/", to: "start" })
  assert.match(
    preview.files.find((entry) => entry.file === "docs.config.ts")!.after!,
    /\/start\/\?keep=true#details/,
  )
  assert.match(
    preview.files.find((entry) => entry.file === "content/json.doc.json")!.after!,
    /\/start\/#details/,
  )
  assert.match(
    preview.files.find((entry) => entry.file === "content/one.ts")!.after!,
    /\/start\/#details/,
  )
  assert.equal(preview.impact.references, 3)
  assert.deepEqual(preview.findings, [])
})

test("moved Markdown and MDX pages keep their owner-relative example variants", async (t) => {
  const root = await fixture(t, {
    "docs.config.ts":
      'export default { dimensions: { framework: { kind: "preference", values: ["solid", "react"], default: "solid" } } }',
    "content/guide/install.mdx": '# Install\n\n<Example ref="./counter" />\n',
    "content/guide/setup.md": "# Setup\n\n:::example ./counter\n:::\n",
    "content/guide/counter.solid.tsx": "export default () => <button>Counter</button>",
    "content/guide/counter.react.tsx": "export default () => <button>React counter</button>",
  })
  for (const [name, suffix, expected] of [
    ["install", "mdx", /ref="\.\.\/guide\/counter"/],
    ["setup", "md", /:::example \.\.\/guide\/counter/],
  ] as const) {
    const request = { kind: "document", from: "/guide/" + name + "/", to: "start/" + name } as const
    const preview = await previewRefactor(root, request)
    const relocated = "content/start/" + name + "." + suffix
    assert.match(preview.files.find(({ file }) => file === relocated)!.after!, expected)
    assert.equal(
      (await applyRefactor(root, { ...request, review: preview.review })).status,
      "applied",
    )
  }
  const published = await compileWebPublication(root)
  for (const route of ["/start/install/", "/start/setup/"]) {
    const page = published.documents.find((item) => item.route === route)
    assert.ok(page)
    const example = page.sections
      .flatMap((section) => section.artifacts)
      .flatMap(({ embeddedExamples }) => embeddedExamples ?? [])[0]
    assert.deepEqual(example?.variants?.map(({ source }) => source).sort(), [
      "content/guide/counter.react.tsx",
      "content/guide/counter.solid.tsx",
    ])
  }
})
