import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { inspectMdx } from "@docs-sdk-dev/core"
import { applyFumadocs, migrateFumadocs } from "../packages/cli/src/migrate.ts"

const source = "tests/fixtures/fumadocs/content/docs"

test("CLI and MCP read a pinned migration file in UTF-8 chunks whose bytes match apply", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { createHash } = await import("node:crypto")
  const { mkdir, mkdtemp, readFile, readdir, rm, writeFile } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { join, resolve } = await import("node:path")
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const root = await mkdtemp(join(tmpdir(), "docs-migration-file-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const input = {
    from: "fumadocs",
    source: "docs",
    scope: "manual",
    sourceBasePath: "/legacy/docs",
  }
  const docs = join(root, input.source)
  await mkdir(docs)
  const original = "---\ntitle: 你好 🌱\n---\n\n讀取🌎。\n\n[Next](/legacy/docs/next#start)\n"
  await writeFile(join(docs, "index.md"), original)
  await writeFile(join(docs, "next.md"), "---\ntitle: Next\n---\n\n## Start\n\nNext step.\n")
  const cli = resolve("packages/cli/dist/cli.js")
  const run = <T>(...args: string[]) =>
    JSON.parse(
      execFileSync(process.execPath, [cli, ...args, "--root", root], { encoding: "utf8" }),
    ) as T
  const review = run<{
    planRevision: string
    items: { path: string; bytes: number; sha256: string }[]
  }>("migrate-page", JSON.stringify({ ...input, section: "files" }))
  const path = "index.md"
  const expectedPlan = review.planRevision as string
  const request = { ...input, path, maxBytes: 7, expectedPlan }
  const first = run<{
    file: unknown
    planRevision: string
    target: string
    text: string
    nextCursor?: string
  }>("migrate-file", JSON.stringify(request))
  const file = review.items.find((item: { path: string }) => item.path === path)!
  assert.deepEqual(first.file, file)
  assert.equal(first.planRevision, expectedPlan)
  assert.equal(first.target, "content/pages/manual")
  assert.ok(first.nextCursor)
  assert.ok(Buffer.byteLength(first.text) <= request.maxBytes)
  let text = first.text as string
  const client = new Client({ name: "migration-file-review", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [cli, "mcp", "--advanced", "--no-project-code", "--root", root],
      }),
    )
    assert.ok(
      (await client.listTools()).tools.some(
        (tool) => tool.name === "docs_migrate_file" && tool.outputSchema,
      ),
    )
    const read = (options: Record<string, unknown>) =>
      client.callTool({ name: "docs_migrate_file", arguments: { ...request, ...options } })
    for (const [options, error] of [
      [{ path: "next.md", cursor: first.nextCursor }, "DOCS_MIGRATION_CURSOR"],
      [{ path: "missing.md" }, "DOCS_MIGRATION_FILE"],
      [{ expectedPlan: undefined }, "DOCS_OPERATION_INPUT"],
    ] as const) {
      const rejected = await read(options)
      assert.equal(rejected.isError, true)
      assert.match(JSON.stringify(rejected.content), new RegExp(error))
    }
    await writeFile(join(docs, "index.md"), original + "\nEdited during review.")
    const stale = await read({ cursor: first.nextCursor })
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_PLAN_STALE/)
    await writeFile(join(docs, "index.md"), original)
    let cursor = first.nextCursor as string | undefined
    for (let index = 0; cursor && index < file.bytes; index++) {
      const response = await read({ cursor })
      assert.equal(response.isError, false, JSON.stringify(response.content))
      const next = response.structuredContent as {
        file: unknown
        planRevision: string
        text: string
        nextCursor?: string
      }
      assert.equal(next.planRevision, expectedPlan)
      assert.deepEqual(next.file, file)
      assert.ok(next.text && Buffer.byteLength(next.text) <= request.maxBytes)
      text += next.text
      cursor = next.nextCursor
    }
    assert.equal(cursor, undefined)
    assert.deepEqual(await readdir(root), ["docs"])
  } finally {
    await client.close()
  }
  assert.match(text, /你好 🌱[\s\S]*讀取🌎。/)
  assert.match(text, /\[Next\]\(next\.md#start\)/)
  assert.equal(Buffer.byteLength(text), file.bytes)
  assert.equal(createHash("sha256").update(text).digest("hex"), file.sha256)
  const applied = run<{ status: string; target: string }>(
    "migrate",
    "fumadocs",
    input.source,
    "--scope",
    input.scope,
    "--source-base",
    input.sourceBasePath,
    "--write",
    "--expected-plan",
    expectedPlan,
  )
  assert.equal(applied.status, "applied")
  assert.deepEqual(await readFile(join(root, applied.target, path)), Buffer.from(text))
})

test("migration reviews and publishes from the old URL prefix to a different scope", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { mkdir, mkdtemp, readFile, rm, symlink, writeFile } = await import("node:fs/promises")
  const { join, resolve } = await import("node:path")
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk", "migrate-source-base-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await mkdir(join(root, "docs/guides"), { recursive: true })
  await writeFile(join(root, "docs/meta.json"), '{"pages":["index","guides"]}')
  await mkdir(join(root, "public/downloads"), { recursive: true })
  await writeFile(join(root, "public/downloads/kit"), "Pinned asset")
  await writeFile(
    join(root, "docs/index.md"),
    "---\ntitle: Home\n---\n\n[Start](/docs/guides/start?edition=v2#install).\n",
  )
  await writeFile(
    join(root, "docs/guides/start.md"),
    "---\ntitle: Start\n---\n\n## Install\n\n[Home](../index) and [Kit](../../downloads/kit).\n",
  )
  const cli = resolve("packages/cli/dist/cli.js")
  const run = <T>(...args: string[]) =>
    JSON.parse(
      execFileSync(process.execPath, [cli, ...args, "--root", root], { encoding: "utf8" }),
    ) as T
  type Review = {
    planRevision: string
    sourceBasePath: string
    redirects: unknown
    skipped: unknown
  }
  const options = { from: "fumadocs", source: "docs", scope: "manual", sourceBasePath: "/docs/" }
  const flags = [
    "fumadocs",
    options.source,
    "--scope",
    options.scope,
    "--source-base",
    options.sourceBasePath,
  ]
  const preview = run<Review>("migrate", ...flags, "--preview")
  assert.equal(preview.sourceBasePath, "/docs")
  assert.deepEqual(preview.redirects, [
    { from: "/docs", to: "/manual/index/" },
    { from: "/docs/guides/start", to: "/manual/guides/start/" },
  ])
  assert.deepEqual(preview.skipped, [])
  const files = run<Review>(
    "migrate-page",
    JSON.stringify({ ...options, section: "files", expectedPlan: preview.planRevision }),
  )
  assert.equal(files.sourceBasePath, "/docs")
  assert.equal(files.planRevision, preview.planRevision)
  for (const sourceBasePath of ["/", "//docs", "/docs/../support", "/docs?query=true"]) {
    await assert.rejects(migrateFumadocs(root, { ...options, sourceBasePath }), {
      code: "DOCS_OPERATION_INPUT",
    })
  }
  await assert.rejects(
    applyFumadocs(root, {
      ...options,
      sourceBasePath: "/support/docs",
      expectedPlan: preview.planRevision,
    }),
    { code: "DOCS_PLAN_STALE" },
  )
  const applied = run<Review>(
    "migrate",
    ...flags,
    "--write",
    "--expected-plan",
    preview.planRevision,
  )
  assert.equal(applied.planRevision, preview.planRevision)
  assert.equal(applied.sourceBasePath, "/docs")
  await writeFile(
    join(root, "docs.config.ts"),
    'import { migratedRedirects } from "./content/pages/manual/redirects.ts"\nexport default { redirects: migratedRedirects }\n',
  )
  run("build")
  const published = (file: string) => readFile(join(root, "dist/site", file), "utf8")
  assert.match(await published("docs/index.html"), /url=\/manual\/index\//)
  assert.match(await published("docs/guides/start/index.html"), /url=\/manual\/guides\/start\//)
  assert.match(
    await published("manual/index/index.html"),
    /href="\/manual\/guides\/start\/\?edition=v2#install"/,
  )
  const start = await published("manual/guides/start/index.html")
  assert.match(start, /href="\/manual\/index\/"/)
  assert.match(start, /href="\/downloads\/kit"/)
})

test("CLI and MCP page through one reviewed migration and reject stale continuations", async (t) => {
  const { execFileSync } = await import("node:child_process")
  const { cp, mkdtemp, readFile, readdir, rm, writeFile } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { join, resolve } = await import("node:path")
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js")
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js")
  const root = await mkdtemp(join(tmpdir(), "docs-migration-pages-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const input = { from: "fumadocs", source: "docs", scope: "manual", sourceBasePath: "/docs" }
  await cp(source, join(root, input.source), { recursive: true })
  await writeFile(join(root, input.source, "custom.mdx"), "# Custom\n\n<CustomWidget />\n")
  await Promise.all(
    Array.from({ length: 101 }, (_, index) =>
      writeFile(
        join(root, input.source, `topic-${index}.md`),
        `---\ntitle: Topic ${index}\n---\n\nTopic content.\n`,
      ),
    ),
  )
  const complete = await migrateFumadocs(root, input)
  assert.ok(complete.files.length > 102)
  assert.ok(complete.skipped.some((page) => page.file === "docs/custom.mdx"))
  const cli = resolve("packages/cli/dist/cli.js")
  const first = JSON.parse(
    execFileSync(
      process.execPath,
      [
        cli,
        "migrate-page",
        JSON.stringify({ ...input, section: "files", limit: 2 }),
        "--root",
        root,
      ],
      { encoding: "utf8" },
    ),
  ) as { planRevision: string; nextOffset: number; total: number; items: unknown[] }
  assert.equal(first.planRevision, complete.planRevision)
  assert.equal(first.nextOffset, 2)
  assert.equal(first.total, complete.files.length)
  assert.deepEqual(first.items, complete.files.slice(0, 2))
  const expectedPlan = first.planRevision
  const client = new Client({ name: "migration-review", version: "1" })
  try {
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [cli, "mcp", "--advanced", "--no-project-code", "--root", root],
      }),
    )
    const listed = await client.listTools()
    assert.ok(listed.tools.some((tool) => tool.name === "docs_migrate_page" && tool.outputSchema))
    const page = (args: Record<string, unknown>) =>
      client.callTool({
        name: "docs_migrate_page",
        arguments: { ...input, section: "files", expectedPlan, ...args },
      })
    for (const section of ["pages", "diagnostics", "redirects", "skipped", "files"] as const) {
      const start: number = section === "files" ? first.nextOffset : 0
      const end = start + 100
      const response = await page({ section, limit: 100, ...(start && { offset: start }) })
      assert.equal(response.isError, false, JSON.stringify(response.content))
      assert.deepEqual(response.structuredContent, {
        planRevision: expectedPlan,
        target: complete.target,
        sourceBasePath: input.sourceBasePath,
        summary: complete.summary,
        section,
        total: complete[section].length,
        items: JSON.parse(JSON.stringify(complete[section].slice(start, end))) as unknown,
        ...(end < complete[section].length && { nextOffset: end }),
      })
    }
    const last = await page({ offset: 102 })
    assert.equal(last.isError, false)
    assert.deepEqual(last.structuredContent, {
      planRevision: expectedPlan,
      target: complete.target,
      sourceBasePath: input.sourceBasePath,
      summary: complete.summary,
      section: "files",
      total: complete.files.length,
      items: complete.files.slice(102),
    })
    const missingPin = await page({ offset: 2, expectedPlan: undefined })
    assert.equal(missingPin.isError, true)
    assert.match(JSON.stringify(missingPin.content), /DOCS_OPERATION_INPUT/)
    assert.deepEqual(await readdir(root), ["docs"])
    const edited = join(root, input.source, "faq.md")
    const original = await readFile(edited, "utf8")
    await writeFile(edited, original + "\nChanged after review.")
    const stale = await page({ offset: first.nextOffset })
    assert.equal(stale.isError, true)
    assert.match(JSON.stringify(stale.content), /DOCS_PLAN_STALE/)
    await writeFile(edited, original)
  } finally {
    await client.close()
  }
  const applied = JSON.parse(
    execFileSync(
      process.execPath,
      [
        cli,
        "migrate",
        "fumadocs",
        input.source,
        "--scope",
        input.scope,
        "--source-base",
        input.sourceBasePath,
        "--write",
        "--expected-plan",
        expectedPlan,
        "--root",
        root,
      ],
      { encoding: "utf8" },
    ),
  ) as { status: string; planRevision: string }
  assert.equal(applied.status, "applied")
  assert.equal(applied.planRevision, expectedPlan)
})

test("inspectMdx lists constructs with original lines and the projection rule", () => {
  const constructs = inspectMdx(
    'import { X } from "x"\n\n<Callout>\nOk.\n</Callout>\n\n<Callout type="warn">\nNo.\n</Callout>\n\n{1 + 1}\n',
    { lineOffset: 4 },
  )
  assert.deepEqual(
    constructs.map((item) => [item.kind, item.name, item.line, item.supported]),
    [
      ["esm", 'import { X } from "x"', 5, false],
      ["jsx", "Callout", 7, true],
      ["jsx", "Callout", 11, true],
      ["expression", "1 + 1", 15, false],
    ],
  )
})

test("a Fumadocs folder compiles to pages in navigation order with routes, groups and redirects", async () => {
  const plan = await migrateFumadocs(process.cwd(), { source })
  assert.deepEqual(
    plan.pages.map((page) => [
      page.group,
      `${page.scope}/${page.id}`,
      page.title,
      page.oldUrl,
      page.route,
      page.bodyLine,
    ]),
    [
      ["Docs", "docs/index", "Introduction", "/docs", "/docs/index/", 5],
      [
        "Guides",
        "docs/guides/install",
        "Installation",
        "/docs/guides/install",
        "/docs/guides/install/",
        5,
      ],
      [
        "Guides",
        "docs/guides/theming",
        "Theming",
        "/docs/guides/theming",
        "/docs/guides/theming/",
        4,
      ],
      ["Guides", "docs/changelog", "Changelog", "/docs/changelog", "/docs/changelog/", 5],
      ["Guides", "docs/faq", "FAQ: common questions", "/docs/faq", "/docs/faq/", 4],
    ],
    "meta.json order, the separator applying to what follows it, and ...rest alphabetically",
  )
  assert.deepEqual(plan.redirects, [{ from: "/docs", to: "/docs/index/" }])
  assert.deepEqual(
    plan.pages.map((page) => page.description ?? null),
    ["What the toolkit does and who it is for.", "Add the package to a project.", null, null, null],
  )
  assert.ok(
    !plan.diagnostics.some(
      (item) => item.code === "MIGRATE_FIELD_DROPPED" && item.message.includes("description"),
    ),
  )
  assert.deepEqual(plan.summary, { pages: 5, ready: 5, needsWork: 0, errors: 0, warnings: 3 })
})

test("everything that does not carry over is a located diagnostic", async () => {
  const plan = await migrateFumadocs(process.cwd(), { source })
  const at = (code: string) =>
    plan.diagnostics
      .filter((item) => item.code === code)
      .map((item) => `${item.source.slice(source.length + 1)}${item.line ? `:${item.line}` : ""}`)
  assert.deepEqual(
    at("MIGRATE_MDX"),
    [],
    "Tabs, Cards, Accordions, a typed Callout and Steps project, and the Fumadocs imports are removed",
  )
  assert.deepEqual(
    at("MIGRATE_IMPORT_REMOVED"),
    ["guides/install.mdx:5", "index.mdx:6", "index.mdx:7"],
    "adjacent imports are each removed",
  )
  assert.deepEqual(at("MIGRATE_FRONTMATTER"), [])
  assert.deepEqual(
    at("MIGRATE_LINK"),
    ["changelog.mdx:6", "index.mdx:16", "index.mdx:17"],
    "Card hrefs are links too",
  )
  assert.match(
    plan.diagnostics.find((item) => item.code === "MIGRATE_LINK")!.message,
    /guides\/install\.mdx/,
  )
  assert.match(
    plan.diagnostics.find((item) => item.code === "MIGRATE_IMPORT_REMOVED")!.message,
    /Tab, Tabs are built into Docs SDK/,
  )
  assert.ok(
    plan.diagnostics.every(
      (item, index, list) =>
        index === 0 ||
        ["error", "warning", "info"].indexOf(list[index - 1]!.severity) <=
          ["error", "warning", "info"].indexOf(item.severity),
    ),
    "errors first",
  )
})

test("inputs outside the project or with invalid scopes are refused", async () => {
  await assert.rejects(migrateFumadocs(process.cwd(), { source: ".." }), {
    code: "DOCS_OPERATION_INPUT",
  })
  await assert.rejects(migrateFumadocs(process.cwd(), { source: "missing/docs" }), {
    code: "DOCS_SOURCE_MISSING",
  })
  await assert.rejects(migrateFumadocs(process.cwd(), { source, scope: "Bad Scope" }), {
    code: "DOCS_OPERATION_INPUT",
  })
})

test("excluded meta.json items are skipped without an unlisted warning", async () => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { join, relative } = await import("node:path")
  await mkdir(".docs-sdk", { recursive: true })
  const folder = await mkdtemp(join(process.cwd(), ".docs-sdk/migrate-"))
  try {
    await writeFile(join(folder, "meta.json"), JSON.stringify({ pages: ["a", "!b"] }))
    await writeFile(join(folder, "a.md"), "---\ntitle: A\n---\n\nKept.\n")
    await writeFile(join(folder, "b.md"), "---\ntitle: B\n---\n\nHidden.\n")
    const plan = await migrateFumadocs(process.cwd(), { source: relative(process.cwd(), folder) })
    assert.deepEqual(
      plan.pages.map((page) => page.id),
      ["a"],
    )
    assert.deepEqual(plan.diagnostics, [])
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})

test("nested meta entries preserve the source URL, group and order across folders", async () => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const root = await mkdtemp(join(tmpdir(), "docs-meta-"))
  try {
    const source = join(root, "content/docs")
    await mkdir(join(source, "core/kernel"), { recursive: true })
    await writeFile(
      join(source, "meta.json"),
      JSON.stringify({
        pages: ["---Kernel---", "core/kernel/b", "core/kernel/a", "../outside", "core/kernel"],
      }),
    )
    for (const id of ["a", "b"])
      await writeFile(join(source, "core/kernel", id + ".md"), `---\ntitle: ${id}\n---\nContent.\n`)
    const plan = await migrateFumadocs(root, { includeContent: true })
    assert.deepEqual(
      plan.pages.map((page) => [page.group, page.oldUrl, page.route]),
      [
        ["Kernel", "/docs/core/kernel/b", "/docs/core/kernel/b/"],
        ["Kernel", "/docs/core/kernel/a", "/docs/core/kernel/a/"],
      ],
    )
    const meta = plan.files.find((file) => file.path === "core/kernel/_meta.json")
    assert.deepEqual(JSON.parse(meta!.text!).pages, ["b", "a"])
    assert.deepEqual(
      plan.diagnostics.map((item) => item.code),
      ["MIGRATE_META_UNKNOWN"],
    )
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("apply writes ready pages atomically as discovered pages, and the migrated project builds", async () => {
  const { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile, readdir } =
    await import("node:fs/promises")
  const { resolve } = await import("node:path")
  const { applyFumadocs } = await import("../packages/cli/src/migrate.ts")
  const { capture, loadProject, project } = await import("../packages/node/src/project.ts")
  const { publish } = await import("../packages/cli/src/web.ts")
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/migrate-apply-"))
  try {
    await copyPlayground(root)
    await cp(resolve("tests/fixtures/fumadocs"), resolve(root, "tests/fixtures/fumadocs"), {
      recursive: true,
    })
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    const faq = resolve(root, source, "faq.md")
    const asset = resolve(root, "public/downloads/kit #1")
    await mkdir(resolve(root, "public/downloads"), { recursive: true })
    const bytes = Buffer.from([0, 255, 10, 128])
    await writeFile(asset, bytes)
    await writeFile(resolve(root, "public/downloads/logo.svg"), "<svg/>")
    const download = "/downloads/kit%20%231?edition=v1#receipt"
    await writeFile(
      faq,
      (await readFile(faq, "utf8")) +
        "\n![Logo](../downloads/logo.svg)\n\n[Kit][kit]\n\n[kit]: " +
        download +
        "\n",
    )
    const reviewed = await migrateFumadocs(root, { source, includeContent: true })
    assert.ok(
      !reviewed.diagnostics.some(
        (item) => item.code === "MIGRATE_ASSET" || item.code === "MIGRATE_LINK_UNKNOWN",
      ),
    )
    await writeFile(asset, Buffer.from([0, 254, 10, 128]))
    await assert.rejects(applyFumadocs(root, { source, expectedPlan: reviewed.planRevision }), {
      code: "DOCS_PLAN_STALE",
    })
    await writeFile(asset, bytes)
    const original = await readFile(faq, "utf8")
    await writeFile(faq, original + "\nChanged after review.")
    await assert.rejects(applyFumadocs(root, { source, expectedPlan: reviewed.planRevision }), {
      code: "DOCS_PLAN_STALE",
    })
    await writeFile(faq, original)
    const result = await applyFumadocs(root, { source, expectedPlan: reviewed.planRevision })
    for (const file of reviewed.files)
      assert.equal(await readFile(resolve(root, reviewed.target, file.path), "utf8"), file.text)
    assert.equal(
      (await applyFumadocs(root, { source, expectedPlan: reviewed.planRevision })).status,
      "already-current",
    )
    const extra = resolve(root, reviewed.target, "extra")
    await writeFile(extra, "user-owned")
    await assert.rejects(applyFumadocs(root, { source, expectedPlan: reviewed.planRevision }), {
      code: "DOCS_WRITE_CONFLICT",
    })
    await rm(extra)
    assert.deepEqual(result.written, [
      "content/pages/docs/index.mdx",
      "content/pages/docs/guides/install.mdx",
      "content/pages/docs/guides/theming.mdx",
      "content/pages/docs/changelog.mdx",
      "content/pages/docs/faq.md",
      "content/pages/docs/_meta.json",
      "content/pages/docs/guides/_meta.json",
      "content/pages/docs/redirects.ts",
    ])
    assert.deepEqual(
      JSON.parse(await readFile(resolve(root, "content/pages/docs/_meta.json"), "utf8")),
      { pages: ["index", "guides", "changelog", "faq"] },
      "the Fumadocs order is kept",
    )
    assert.deepEqual(result.skipped, [])
    assert.doesNotMatch(
      await readFile(resolve(root, "content/pages/docs/guides/install.mdx"), "utf8"),
      /import/,
      "the Fumadocs import is removed",
    )
    assert.match(
      await readFile(resolve(root, "content/pages/docs/changelog.mdx"), "utf8"),
      /\]\(guides\/install\.mdx\)/,
      "the link names the file",
    )
    assert.equal(
      await readFile(resolve(root, "content/pages/docs/index.mdx"), "utf8"),
      "---\nroute: /docs/index/\ntitle: Introduction\ndescription: What the toolkit does and who it is for.\n---\nThe toolkit renders accessible components.\n\n<Callout>\nRequires Node 22 or newer.\n</Callout>\n\n<Cards>\n" +
        '  <Card title="Installation" href="guides/install.mdx" description="Add the package." />\n  <Card title="Theming" href="guides/theming.mdx" />\n' +
        '</Cards>\n\n<Accordions type="single">\n<Accordion title="Does it need JavaScript?">\nNo. Pages are readable without it.\n</Accordion>\n</Accordions>\n',
      "authored YAML and reviewed route retained, both imports removed",
    )
    assert.deepEqual(
      (await readdir(resolve(root, ".docs-sdk"))).filter((name) => name.startsWith("migrate-")),
      [],
      "no staging left",
    )
    await assert.rejects(applyFumadocs(root, { source }), { code: "DOCS_WRITE_CONFLICT" })

    const definition = resolve(root, "content/settings.ts")
    const text = await readFile(definition, "utf8")
    // Pages need no registration; only the redirects are wired in.
    await writeFile(
      definition,
      `import { migratedRedirects } from "./pages/docs/redirects.ts"\n${text.replace(
        "export const redirects = [",
        "export const redirects = [\n  ...migratedRedirects,",
      )}`,
    )
    const snapshot = await capture(root)
    const loaded = await loadProject(root, snapshot)
    const documents = await project(snapshot, loaded).compile()
    assert.deepEqual(
      documents
        .filter((document) => document.identity.scope.startsWith("docs"))
        .map((document) => [document.route, document.title]),
      [
        ["/docs/index/", "Introduction"],
        ["/docs/guides/install/", "Installation"],
        ["/docs/guides/theming/", "Theming"],
        ["/docs/changelog/", "Changelog"],
        ["/docs/faq/", "FAQ: common questions"],
      ],
    )
    assert.deepEqual(
      loaded.redirects?.slice(0, 1),
      [{ from: "/docs/", to: "/docs/index/" }],
      "the old section URL redirects",
    )
    await publish(root, snapshot, documents, {
      contracts: loaded.contracts,
      redirects: loaded.redirects,
    })
    assert.match(
      await readFile(resolve(root, "dist/site/docs/index.html"), "utf8"),
      /<meta http-equiv="refresh" content="0; url=\/docs\/index\/">/,
    )
    const index = await readFile(resolve(root, "dist/site/docs/index/index.html"), "utf8")
    const faqHtml = await readFile(resolve(root, "dist/site/docs/faq/index.html"), "utf8")
    assert.ok(faqHtml.includes('href="' + download + '"'))
    assert.ok(faqHtml.includes('src="/downloads/logo.svg"'))
    assert.deepEqual(await readFile(resolve(root, "dist/site/downloads/kit #1")), bytes)
    assert.match(index, /Requires Node 22 or newer/)
    assert.match(
      index,
      /<meta name="description" content="What the toolkit does and who it is for\.">/,
      "the description carries over",
    )
    assert.match(
      await readFile(resolve(root, "dist/site/docs/guides/theming/index.html"), "utf8"),
      /<ol data-docs-steps="">\s*<li>Pick colors\.<\/li>/,
    )
    const install = await readFile(
      resolve(root, "dist/site/docs/guides/install/index.html"),
      "utf8",
    )
    assert.match(
      install,
      /<strong>npm<\/strong>[\s\S]*npm install toolkit[\s\S]*<strong>bun<\/strong>/,
      "Tabs become labelled panels",
    )
    assert.match(install, /<strong>Warning<\/strong>/)
    assert.match(
      await readFile(resolve(root, "dist/site/docs/changelog/index.html"), "utf8"),
      /href="\/docs\/guides\/install\/"/,
      "the rewritten link resolves to the migrated page",
    )

    // The old section URL is also the scope's own URL, which opens its first page, so dropping the migrated redirect
    // breaks nothing.
    await writeFile(
      definition,
      (await readFile(definition, "utf8")).replace("  ...migratedRedirects,\n", ""),
    )
    const { impact } = await import("../packages/cli/src/impact.ts")
    const report = await impact(root)
    assert.ok(report.mode === "semantic")
    assert.deepEqual(report.removedRoutes, [])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("links come from the syntax tree: code is ignored and reference definitions are fixed on apply", async () => {
  const { mkdir, mkdtemp, readFile, rm, writeFile } = await import("node:fs/promises")
  const { join, relative } = await import("node:path")
  const { applyFumadocs } = await import("../packages/cli/src/migrate.ts")
  await mkdir(".docs-sdk", { recursive: true })
  // A project of its own, since migrated pages are written to its content/pages.
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/migrate-links-"))
  const folder = join(root, "fumadocs")
  try {
    await mkdir(folder)
    await writeFile(
      join(folder, "a.md"),
      "---\ntitle: A\n---\n\nRead the [guide][g] or [B](./b).\n\n```md\nSee [old](./missing) here.\n```\n\n[g]: ./b\n",
    )
    await writeFile(join(folder, "b.md"), "---\ntitle: B\n---\n\nTarget.\n")
    const source = relative(root, folder)
    const plan = await migrateFumadocs(root, { source, scope: "links" })
    assert.deepEqual(
      plan.diagnostics.map((item) => [item.code, item.line]),
      [
        ["MIGRATE_LINK", 5],
        ["MIGRATE_LINK", 11],
      ],
      "the inline link and the definition; the link in the code block is not reported",
    )
    await assert.rejects(
      applyFumadocs(root, { source, scope: "links", target: "content/migrated" }),
      { code: "DOCS_OPERATION_INPUT" },
      "pages are found by their folder, so the target is the scope's folder",
    )
    const result = await applyFumadocs(root, { source, scope: "links" })
    assert.deepEqual(result.skipped, [])
    const written = await readFile(join(root, "content/pages/links/a.md"), "utf8")
    assert.match(written, /^---\ntitle: A\n---\n/, "the title is kept as frontmatter")
    assert.match(written, /\[B\]\(b\.md\)/)
    assert.match(written, /^\[g\]: b\.md$/m)
    assert.match(written, /See \[old\]\(\.\/missing\) here\./, "code is untouched")
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test("images: site paths must be copied into public/, relative images are errors", async () => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { resolve, relative } = await import("node:path")
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const directory = await mkdtemp(resolve(".docs-sdk/migrate-images-"))
  try {
    await writeFile(
      resolve(directory, "index.md"),
      "---\ntitle: Home\n---\n\n![Logo](/images/logo.png)\n\n![Diagram](./diagram.png)\n\n![Icon][LOGO] and [download][logo].\n\n[logo]: /images/icon.svg\n\n[local]: ./icon.svg\n\n![local][]\n",
    )
    const plan = await migrateFumadocs(process.cwd(), {
      source: relative(process.cwd(), directory),
    })
    assert.deepEqual(
      plan.diagnostics
        .filter((item) => item.code.startsWith("MIGRATE_ASSET"))
        .map((item) => [item.code, item.severity, item.line]),
      [
        ["MIGRATE_ASSET_RELATIVE", "error", 7],
        ["MIGRATE_ASSET_RELATIVE", "error", 13],
        ["MIGRATE_ASSET", "warning", 5],
        ["MIGRATE_ASSET", "warning", 11],
      ],
    )
    assert.match(
      plan.diagnostics.find((item) => item.code === "MIGRATE_ASSET")!.message,
      /Copy it to public\/images\/logo\.png/,
    )
    assert.ok(
      !plan.diagnostics.some((item) => item.code === "MIGRATE_LINK_UNKNOWN"),
      "images are not page links",
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("review counts writable pages and redirects after following blocked dependencies", async (t) => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const root = await mkdtemp(join(tmpdir(), "docs-ready-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const source = "docs"
  await mkdir(join(root, source))
  for (const [name, body] of Object.entries({
    index: "[Next](/docs/middle)",
    middle: "[Home](/docs) and [Demo](/docs/demo)",
    demo: "<CustomDemo />",
    ready: "[Self](/docs/ready)",
  }))
    await writeFile(join(root, source, name + ".mdx"), `---\ntitle: ${name}\n---\n${body}\n`)
  const plan = await migrateFumadocs(root, { source })
  assert.deepEqual([plan.summary.pages, plan.summary.ready, plan.summary.needsWork], [4, 1, 3])
  assert.deepEqual(plan.redirects, [])
  const applied = await applyFumadocs(root, { source, expectedPlan: plan.planRevision })
  assert.deepEqual(applied.skipped, plan.skipped)
  assert.deepEqual(
    plan.skipped.map((item) => item.file),
    ["docs/demo.mdx", "docs/middle.mdx", "docs/index.mdx"],
  )
  assert.deepEqual(
    applied.written.filter((path) => path.endsWith(".mdx")),
    ["content/pages/docs/ready.mdx"],
  )
})

test("meta.json problems are located diagnostics, and pages still migrate", async () => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { join, relative } = await import("node:path")
  await mkdir(".docs-sdk", { recursive: true })
  const folder = await mkdtemp(join(process.cwd(), ".docs-sdk/migrate-meta-"))
  try {
    await writeFile(
      join(folder, "meta.json"),
      JSON.stringify({ pages: ["a", "[GitHub](https://github.com/acme/docs)", "ghost", "guides"] }),
    )
    await writeFile(join(folder, "a.md"), "---\ntitle: A\n---\n\nFirst.\n")
    await mkdir(join(folder, "guides"))
    await writeFile(join(folder, "guides/meta.json"), '{ "pages": [')
    await writeFile(join(folder, "guides/z.md"), "---\ntitle: Z\n---\n\nLast.\n")
    await writeFile(join(folder, "guides/b.md"), "---\ntitle: B\n---\n\nSecond.\n")
    const source = relative(process.cwd(), folder)
    const plan = await migrateFumadocs(process.cwd(), { source })
    assert.deepEqual(
      plan.diagnostics
        .filter((item) => item.code.startsWith("MIGRATE_META"))
        .map((item) => [item.code, item.severity, item.source]),
      [
        ["MIGRATE_META", "error", `${source}/guides/meta.json`],
        ["MIGRATE_META_LINK", "warning", `${source}/meta.json`],
        ["MIGRATE_META_UNKNOWN", "warning", `${source}/meta.json`],
      ],
    )
    assert.match(
      plan.diagnostics.find((item) => item.code === "MIGRATE_META_UNKNOWN")!.message,
      /lists ghost, which does not exist/,
    )
    assert.deepEqual(
      plan.pages.map((page) => page.id),
      ["a", "b", "z"],
      "a folder whose meta.json cannot be read lists its pages alphabetically",
    )
    assert.equal(
      plan.summary.ready,
      3,
      "a broken meta.json is the folder's problem, not its pages'",
    )
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
})

test("migration pins raw UTF-8 inputs and skips undecodable pages and their dependants", async (t) => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { join } = await import("node:path")
  const { tmpdir } = await import("node:os")
  const root = await mkdtemp(join(tmpdir(), "docs-migration-encoding-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const docs = join(root, "docs")
  const options = { source: "docs", scope: "manual" }
  await mkdir(docs)
  await writeFile(join(docs, "index.md"), "---\ntitle: Index\n---\n\n[Open the page](./broken).")
  await writeFile(join(docs, "ready.md"), "---\ntitle: Ready\n---\n\nValid 中文.")
  const damaged = (byte: number) =>
    Buffer.concat([Buffer.from("---\ntitle: Broken\n---\n\n"), Buffer.of(byte)])
  await writeFile(join(docs, "broken.md"), damaged(0xc0))
  const first = await migrateFumadocs(root, options)
  assert.ok(
    first.diagnostics.some(
      (item) =>
        item.code === "MIGRATE_ENCODING" &&
        item.source === "docs/broken.md" &&
        item.severity === "error",
    ),
  )
  assert.deepEqual(
    first.skipped.map((page) => page.file),
    ["docs/broken.md", "docs/index.md"],
  )
  assert.ok(first.files.some((file) => file.path === "ready.md"))
  assert.ok(!first.files.some((file) => file.path === "broken.md" || file.path === "index.md"))
  await writeFile(join(docs, "broken.md"), damaged(0xc1))
  const updated = await migrateFumadocs(root, options)
  assert.deepEqual(updated.diagnostics, first.diagnostics)
  assert.deepEqual(updated.files, first.files)
  assert.notEqual(updated.planRevision, first.planRevision)
  await assert.rejects(applyFumadocs(root, { ...options, expectedPlan: first.planRevision }), {
    code: "DOCS_PLAN_STALE",
  })
})

test("invalid navigation metadata and malformed MDX receive located diagnostics without stopping ready pages", async (t) => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { join } = await import("node:path")
  const { tmpdir } = await import("node:os")
  const root = await mkdtemp(join(tmpdir(), "docs-migration-invalid-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const docs = join(root, "docs")
  await mkdir(docs)
  await writeFile(join(docs, "ready.md"), '---\ntitle: ""\n---\n\nValid text.')
  await writeFile(
    join(docs, "broken.mdx"),
    "---\ntitle: Broken\n---\n\nIntro.\n\n<Callout title=>\n",
  )
  await writeFile(
    join(docs, "unclosed.mdx"),
    "---\ntitle: Unclosed\n---\n\n<Callout>\n\nUnclosed.\n",
  )
  for (const metadata of [
    "null",
    '{"pages":"ready"}',
    '{"pages":[42]}',
    '{"title":12}',
    Buffer.of(0xc0),
  ]) {
    await writeFile(join(docs, "meta.json"), metadata)
    const plan = await migrateFumadocs(root, { source: "docs", includeContent: true })
    assert.ok(
      plan.diagnostics.some(
        (item) =>
          item.source === "docs/meta.json" &&
          item.severity === "error" &&
          item.code === (typeof metadata === "string" ? "MIGRATE_META" : "MIGRATE_ENCODING"),
      ),
    )
    assert.deepEqual(
      plan.diagnostics
        .filter((item) => item.code === "MIGRATE_MDX_SYNTAX")
        .map((item) => [item.source, item.line]),
      [
        ["docs/broken.mdx", 7],
        ["docs/unclosed.mdx", undefined],
      ],
    )
    assert.deepEqual(
      plan.skipped.map((page) => page.file),
      ["docs/broken.mdx", "docs/unclosed.mdx"],
    )
    assert.match(
      plan.files.find((file) => file.path === "ready.md")!.text!,
      /^---\ntitle: "?ready"?\n---\n/,
    )
  }
})

test("migrated links preserve exact query and fragment suffixes for another page and the current page", async (t) => {
  const { mkdtemp, mkdir, writeFile, readFile, rm } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const root = await mkdtemp(join(tmpdir(), "migrate-url-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "docs"))
  await writeFile(
    join(root, "docs/a.md"),
    [
      "---",
      "title: A",
      "---",
      "",
      "[Details](/docs/b?tab=api%2Fv1#heading)",
      "",
      "[Here](?edition=one#section)",
      "",
      "[External](//example.org/docs/b)",
      "",
      "## Section",
    ].join("\n"),
  )
  await writeFile(join(root, "docs/b.md"), "---\ntitle: B\n---\n\n## Heading")
  const result = await applyFumadocs(root, { source: "docs", scope: "docs" })
  assert.deepEqual(result.skipped, [])
  const output = await readFile(join(root, "content/pages/docs/a.md"), "utf8")
  assert.ok(output.includes("[Details](b.md?tab=api%2Fv1#heading)"))
  assert.ok(output.includes("[Here](a.md?edition=one#section)"))
  assert.ok(output.includes("[External](//example.org/docs/b)"))
})

test("migration rewrites destination tokens and preserves surrounding source", async (t) => {
  const { mkdtemp, mkdir, writeFile, readFile, rm } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const root = await mkdtemp(join(tmpdir(), "migrate-destination-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "docs"))
  const body = [
    "範例 `[sample](/docs/b)` [first](/docs/b) [second](</docs/b> 'title')",
    "",
    "[escaped](/docs/&#98;&#63;q=one\\)two&amp;x)",
    "",
    "[next](",
    '  </docs/b> "second line")',
    "",
    '[id]: </docs/b> "reference title"',
    "",
    "[Use][id]",
    "",
  ].join("\n")
  await writeFile(join(root, "docs/a.md"), "---\ntitle: A\n---\n\n" + body)
  await writeFile(join(root, "docs/b.md"), "# B")
  const card = "<Cards>\n  <Card title='Demo' href = '/docs/b?q=&apos;x&apos;' />\n</Cards>"
  await writeFile(join(root, "docs/card.mdx"), card)
  const plan = await migrateFumadocs(root, { source: "docs", includeContent: true })
  const result = await applyFumadocs(root, { source: "docs", expectedPlan: plan.planRevision })
  assert.deepEqual(result.skipped, [])
  assert.ok(
    (await readFile(join(root, "content/pages/docs/card.mdx"), "utf8")).endsWith(
      card.replace("/docs/b", "b.md"),
    ),
  )
  const output = await readFile(join(root, "content/pages/docs/a.md"), "utf8")
  const expected = body
    .replace("/docs/&#98;", "b.md")
    .replaceAll("/docs/b", "b.md")
    .replace("[sample](b.md)", "[sample](/docs/b)")
  assert.ok(output.endsWith(expected), output)
})

test("migration retains structured YAML, previews the compiled title, and locates conflicting page fields", async (t) => {
  const { mkdir, mkdtemp, rm, writeFile } = await import("node:fs/promises")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const { readPage } = await import("@docs-sdk-dev/core")
  const root = await mkdtemp(join(tmpdir(), "docs-migration-yaml-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "docs"))
  const yaml = "description: >-\n  Read this\n  first.\nlabels:\n  - nested\nconfig: {active: true}"
  await writeFile(
    join(root, "docs/start.md"),
    "---\n" + yaml + "\n---\n\n# Getting started\n\nWelcome.\n",
  )
  await writeFile(
    join(root, "docs/conflict.md"),
    "---\ntitle: Conflict\nslug: existing\n---\nBody.\n",
  )
  await writeFile(join(root, "docs/invalid.md"), "---\ntitle: A\ntitle: B\n---\nBody.\n")
  const review = await migrateFumadocs(root, { source: "docs", includeContent: true })
  const page = review.pages.find((page) => page.id === "start")!
  assert.equal(page.title, "Getting started")
  assert.equal(page.description, "Read this first.")
  const file = review.files.find((file) => file.path === "start.md")!
  const compiled = readPage("docs/start.md", file.text!, "content/pages/docs/start.md")
  assert.deepEqual(compiled.meta, { labels: ["nested"], config: { active: true } })
  assert.deepEqual(review.skipped.map((item) => item.file).sort(), [
    "docs/conflict.md",
    "docs/invalid.md",
  ])
  assert.ok(review.diagnostics.some((d) => d.code === "MIGRATE_FIELD_CONFLICT" && d.line === 3))
  assert.ok(
    review.diagnostics.some(
      (d) => d.code === "MIGRATE_FRONTMATTER" && d.line === 3 && d.severity === "error",
    ),
  )
})
