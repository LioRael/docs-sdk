import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import test from "node:test"
import { execute, parseCommand } from "@docs-sdk-dev/cli"

test("eject previews, pins and applies local Site source, preserves edits and renders the owned layout", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/eject-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(root, "content/pages/guide/start.md"),
    "# Start\n\nThe published handbook.\n",
  )
  await symlink(resolve("node_modules"), join(root, "node_modules"), "dir")
  await writeFile(
    join(root, "content/pages/guide/example.mdx"),
    "# Examples\n\n<Callout>\nImportant note.\n</Callout>\n",
  )
  const html = async () => {
    const response = await execute(root, { operation: "docs.build" })
    assert.equal(response.status, "ok", JSON.stringify(response.diagnostics))
    return readFile(join(root, "dist/site/guide/start/index.html"), "utf8")
  }
  const before = await html()
  const cmd = (...args: string[]) => parseCommand("eject", args)!
  for (const [name, expectedFile] of Object.entries({
    theme: "site/theme.tsx",
    layout: "site/layout.tsx",
    component: "site/renderers.tsx",
    site: "site/render-page.ts",
  })) {
    const preview = await execute(root, cmd(name), ["read"], false)
    assert.equal(preview.status, "ok", JSON.stringify(preview.diagnostics))
    const { file, review, pin } = preview.result as {
      file: string
      review: string
      pin: { revision: string }
    }
    assert.equal(file, expectedFile)
    assert.match(pin.revision, /^[a-f0-9]{64}$/)
    assert.equal(
      (await execute(root, cmd(name, "--apply", review), ["read"], false)).status,
      "denied",
    )
    assert.equal(
      (await execute(root, cmd(name, "--apply", "a".repeat(64)), ["write"], false)).diagnostics[0]
        ?.code,
      "DOCS_PLAN_STALE",
    )
    assert.equal((await execute(root, cmd(name, "--apply", review), ["write"], false)).status, "ok")
    assert.equal(((await execute(root, cmd(name))).result as { status: string }).status, "current")
  }
  const owned = await html()
  const article = (s: string) => /<main[\s\S]+?<\/main>/.exec(s)?.[0]
  assert.ok(article(before)?.includes("published handbook"))
  assert.equal(article(owned), article(before))
  const page = join(root, "site/render-page.ts"),
    component = join(root, "site/renderers.tsx")
  await writeFile(
    page,
    (await readFile(page, "utf8")).replace(
      "return page.renderDefault()",
      'return page.renderDefault().replace("</head>", "<meta name=owned-site></head>")',
    ),
  )
  const renderer = await readFile(component, "utf8")
  const customized = renderer.replace(
    /<>\{props\.renderDefault\(\)\}<\/>/,
    '<aside data-owned-callout="yes">{props.renderDefault()}</aside>',
  )
  assert.notEqual(customized, renderer)
  await writeFile(component, customized)
  assert.match(await html(), /name=owned-site/)
  assert.match(
    await readFile(join(root, "dist/site/guide/example/index.html"), "utf8"),
    /data-owned-callout="yes"/,
  )
  const layout = join(root, "site/layout.tsx")
  const defaultLayout = await readFile(layout, "utf8")
  const ownedLayout = defaultLayout
    .replace("props.themeLayout()", '<div data-owned="yes">{props.themeLayout()}</div>')
    .replace(/data-docs-layout(?=\s+data-layout\b)/, 'data-docs-layout data-owned="yes"')
  assert.notEqual(ownedLayout, defaultLayout)
  await writeFile(layout, ownedLayout)
  assert.match(await html(), /data-owned="yes"/)
  assert.equal((await execute(root, cmd("layout"))).diagnostics[0]?.code, "DOCS_WRITE_CONFLICT")
})

test("an installed source registry supports reviewed upgrades and rollback to a prior package version", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/registry-source-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pkg = join(root, "node_modules/presentation")
  await mkdir(pkg, { recursive: true })
  const install = async (version: string, color: string) => {
    await writeFile(
      join(pkg, "package.json"),
      JSON.stringify({
        name: "presentation",
        version,
        docsSdkRegistry: {
          accent: { source: "style.css", target: "site/style.css" },
        },
      }),
    )
    await writeFile(join(pkg, "style.css"), ":root { --accent: " + color + "; }\n")
  }
  const args = ["accent", "--package", "presentation"]
  const preview = async () =>
    (await execute(root, parseCommand("eject", args)!)).result as {
      status: string
      previous?: { version: string }
      review: string
    }
  const apply = (review: string) =>
    execute(root, parseCommand("eject", [...args, "--apply", review])!)
  await install("1.0.0", "blue")
  const first = await preview()
  assert.equal((await apply(first.review)).status, "ok")
  const original = await readFile(join(root, "site/style.css"), "utf8")
  await install("1.1.0", "green")
  const update = await preview()
  assert.equal(update.previous?.version, "1.0.0")
  assert.equal((await apply(first.review)).diagnostics[0]?.code, "DOCS_PLAN_STALE")
  assert.equal((await apply(update.review)).status, "ok")
  await install("1.0.0", "blue")
  assert.equal((await apply((await preview()).review)).status, "ok")
  assert.equal(await readFile(join(root, "site/style.css"), "utf8"), original)
})

test("a checked-out registry reuses package review and ownership rules", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/local-registry-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const vendor = join(root, "vendor")
  await mkdir(vendor)
  const manifest = {
    name: "brand",
    version: "2.0.0",
    docsSdkRegistry: { accent: { source: "accent.css", target: "site/accent.css" } },
  }
  await writeFile(join(vendor, "registry.json"), JSON.stringify(manifest))
  await writeFile(join(vendor, "accent.css"), "body { color: blue }")
  const args = ["source", "accent", "--registry", "vendor/registry.json"]
  const preview = await execute(root, parseCommand("add", args)!, ["read"], false)
  assert.equal(preview.status, "ok")
  const { pin, review } = preview.result as {
    pin: { registry: string; version: string }
    review: string
  }
  assert.equal(pin.registry, "vendor/registry.json")
  assert.equal(pin.version, "2.0.0")
  assert.equal(
    (await execute(root, parseCommand("add", [...args, "--apply", review])!, ["write"], false))
      .status,
    "ok",
  )
  await writeFile(join(root, "site/accent.css"), "body { color: green }")
  assert.equal(
    (await execute(root, parseCommand("add", args)!)).diagnostics[0]?.code,
    "DOCS_WRITE_CONFLICT",
  )
  assert.throws(() => parseCommand("add", [...args, "--package", "brand"]))
  await symlink(resolve("package.json"), join(vendor, "outside.json"))
  assert.equal(
    (
      await execute(
        root,
        parseCommand("add", ["source", "accent", "--registry", "vendor/outside.json"])!,
      )
    ).diagnostics[0]?.code,
    "DOCS_REGISTRY_RESOURCE",
  )
})

test("one checked-out catalog lists, pins and upgrades templates and Site source through the public registry commands", async (t) => {
  const root = await mkdtemp(resolve(".docs-sdk/mixed-registry-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "upstream"))
  const manifest = join(root, "upstream/package.json"),
    code = join(root, "upstream/theme.tsx")
  const publish = (version: string) =>
    writeFile(
      manifest,
      JSON.stringify({
        name: "product-docs",
        version,
        docsSdkTemplates: { legacy: { id: "legacy", sections: [] } },
        docsSdkRegistry: {
          theme: { kind: "source", source: "theme.tsx", target: "site/theme.tsx" },
          recipe: {
            kind: "template",
            definition: {
              id: "recipe",
              sections: [{ id: "intro", markdown: "Release " + version }],
            },
          },
        },
      }),
    )
  await publish("1")
  await writeFile(code, "export default {}\n")
  const location = ["--registry", "upstream/package.json"]
  const command = (...args: string[]) => parseCommand("registry", [...args, ...location])!
  const list = await execute(root, command("list"), ["read"], false)
  assert.deepEqual((list.result as { entries: unknown }).entries, [
    { name: "legacy", kind: "template" },
    { name: "recipe", kind: "template" },
    { name: "theme", kind: "source" },
  ])
  for (const [name, mode] of [
    ["theme", "copy"],
    ["recipe", "package"],
  ] as const) {
    const preview = await execute(root, command("preview", name, "--mode", mode), ["read"], false)
    assert.equal(preview.status, "ok", JSON.stringify(preview.diagnostics))
    const { review } = preview.result as { review: string }
    const request = command("apply", name, "--mode", mode, "--review", review)
    assert.equal((await execute(root, request, ["read"], false)).status, "denied")
    assert.equal((await execute(root, request, ["read", "write"], false)).status, "ok")
  }
  const file = "content/templates/recipe.template.json"
  const record = await readFile(join(root, file), "utf8")
  const { loadRegistryTemplate } = await import("../packages/node/src/template-registry.ts")
  assert.equal((await loadRegistryTemplate(root, record, file)).id, "recipe")
  await publish("2")
  await assert.rejects(() => loadRegistryTemplate(root, record, file), {
    code: "DOCS_TEMPLATE_INVALID_CONFIG",
  })
  const upgrade = await execute(
    root,
    command("preview", "recipe", "--mode", "package"),
    ["read"],
    false,
  )
  assert.equal((upgrade.result as { status: string }).status, "upgrade")
  await publish("3")
  const stale = await execute(
    root,
    command(
      "apply",
      "recipe",
      "--mode",
      "package",
      "--review",
      (upgrade.result as { review: string }).review,
    ),
    ["read", "write"],
    false,
  )
  assert.equal(stale.diagnostics[0]?.code, "DOCS_PLAN_STALE")
  await writeFile(join(root, "site/theme.tsx"), "/* edited */\n")
  assert.equal(
    (await execute(root, command("preview", "theme"), ["read"], false)).diagnostics[0]?.code,
    "DOCS_WRITE_CONFLICT",
  )
  const invalid = JSON.parse(await readFile(manifest, "utf8")) as {
    docsSdkRegistry: Record<string, unknown>
  }
  invalid.docsSdkRegistry.legacy = invalid.docsSdkRegistry.recipe
  await writeFile(manifest, JSON.stringify(invalid))
  assert.equal(
    (await execute(root, command("list"), ["read"], false)).diagnostics[0]?.code,
    "DOCS_SOURCE_INVALID",
  )
})

test("checked-out registry source installations retain kinds, executable modules and skill frontmatter", async (t) => {
  const root = await mkdtemp(resolve(".docs-sdk/registry-kinds-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, "registry"))
  const entries = Object.fromEntries(
    Object.entries({
      component: "site/widgets/badge.tsx",
      theme: "site/theme.tsx",
      layout: "site/layout.tsx",
      source: "content/sources/articles.source.ts",
      extension: "content/extensions/articles.ts",
      example: "examples/badge.svelte",
      contract: "content/contracts/has-title.ts",
      skill: "skills/document-check/SKILL.md",
    }).map(([kind, target]) => [
      kind,
      { kind, source: kind, target, dependencies: ["product-sdk"] },
    ]),
  )
  const skill = "---\nname: document-check\ndescription: Check documents\n---\n# Verify\n"
  for (const [kind, item] of Object.entries(entries)) {
    await writeFile(
      join(root, "registry", item.source),
      kind === "skill"
        ? skill
        : kind === "example"
          ? "<p>Badge</p>\n"
          : 'export default "installed"\n',
    )
  }
  await writeFile(
    join(root, "registry/index.json"),
    JSON.stringify({ name: "company-docs", version: "1", docsSdkRegistry: entries }),
  )
  const command = (...args: string[]) =>
    parseCommand("registry", [...args, "--registry", "registry/index.json"])!
  for (const [kind, item] of Object.entries(entries)) {
    const preview = await execute(root, command("preview", kind), ["read"], false)
    assert.equal(preview.status, "ok", JSON.stringify(preview.diagnostics))
    const plan = preview.result as { review: string; file: string; dependencies: string[] }
    assert.equal(plan.file, item.target)
    assert.deepEqual(plan.dependencies, ["product-sdk"])
    const bound = await execute(
      root,
      command("preview", kind, "--mode", "package"),
      ["read"],
      false,
    )
    assert.equal(bound.status, "ok", JSON.stringify(bound.diagnostics))
    const binding = bound.result as { review: string; file: string; pin: { kind: string } }
    assert.equal(binding.pin.kind, kind)
    assert.notEqual(binding.file, item.target)
    assert.equal(
      (
        await execute(
          root,
          command("apply", kind, "--mode", "package", "--review", binding.review),
          ["write"],
          false,
        )
      ).status,
      "ok",
    )
    await assert.rejects(readFile(join(root, item.target)), { code: "ENOENT" })
    assert.equal(
      (await execute(root, command("apply", kind, "--review", plan.review), ["write"], false))
        .status,
      "ok",
    )
    const body = await readFile(join(root, item.target), "utf8")
    if (kind === "skill") assert.ok(body.startsWith(skill))
    if (kind === "example") assert.ok(body.startsWith("<p>Badge</p>"))
    const current = await execute(root, command("preview", kind), ["read"], false)
    assert.equal((current.result as { status: string }).status, "current")
    await writeFile(join(root, item.target), body + "edited\n")
    assert.equal(
      (await execute(root, command("preview", kind), ["read"], false)).diagnostics[0]?.code,
      "DOCS_WRITE_CONFLICT",
    )
  }
  const list = await execute(root, command("list"), ["read"], false)
  assert.deepEqual(
    (list.result as { entries: { kind: string }[] }).entries.map((x) => x.kind).sort(),
    Object.keys(entries).sort(),
  )
})

test("installed source and extension modules participate in an ordinary Site build", async (t) => {
  const root = await mkdtemp(resolve(".docs-sdk/registry-module-host-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  await mkdir(join(root, "upstream"))
  await mkdir(join(root, "articles"))
  await writeFile(join(root, "articles/start.md"), "# Installed source\n\nPortable body.")
  await writeFile(
    join(root, "upstream/records.ts"),
    'import {files} from "@docs-sdk-dev/core/authoring"\nexport default Object.assign(files("articles/*.md"),{sourceId:"owned"})\n',
  )
  await writeFile(
    join(root, "upstream/nav.ts"),
    'import {nav} from "@docs-sdk-dev/core"\nexport default {id:"owned-nav",version:"1",navigation:{transform:()=>[nav.document("owned/start",{title:"From installed extension"})]}}\n',
  )
  await writeFile(
    join(root, "upstream/catalog.json"),
    JSON.stringify({
      name: "owned",
      version: "1",
      docsSdkRegistry: {
        records: {
          kind: "source",
          source: "records.ts",
          target: "content/sources/owned.source.ts",
        },
        navigation: {
          kind: "extension",
          source: "nav.ts",
          target: "content/extensions/nav.extension.ts",
        },
      },
    }),
  )
  for (const name of ["records", "navigation"]) {
    const command = (...args: string[]) =>
      parseCommand("registry", [...args, "--registry", "upstream/catalog.json"])!
    const preview = await execute(root, command("preview", name))
    const review = (preview.result as { review: string }).review
    assert.equal(
      (await execute(root, command("apply", name, "--review", review), ["write"], false)).status,
      "ok",
    )
  }
  const build = await execute(root, { operation: "docs.build" })
  assert.equal(build.status, "ok", JSON.stringify(build.diagnostics))
  const html = await readFile(join(root, "dist/site/owned/start/index.html"), "utf8")
  assert.ok(html.includes("From installed extension") && html.includes("Portable body."))
})

test("the registry activates only a reviewed npm extension and tracks upgrades and removal", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/registry-extension-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const owner = "@sample/docs-extension"
  const installed = join(root, "node_modules", owner)
  const target = "content/extensions/handbook.extension.ts"
  const specifier = owner + "/handbook"
  const marker = join(root, ".docs-sdk", "extension-ran.txt")
  await mkdir(installed, { recursive: true })
  await mkdir(join(root, ".docs-sdk"), { recursive: true })
  await mkdir(join(root, "content/pages/handbook"), { recursive: true })
  await writeFile(join(root, "content/pages/handbook/start.md"), "# Start\n\nWelcome.")
  const install = async (version: string, title: string, entry = "./extension.js") => {
    await writeFile(
      join(installed, "package.json"),
      JSON.stringify({
        name: owner,
        version,
        type: "module",
        exports: { "./handbook": { import: entry } },
        docsSdkRegistry: {
          handbook: { kind: "extension", source: "extension.js", target, module: specifier },
        },
      }),
    )
    await writeFile(join(installed, "wrong.js"), "throw Error('Unreviewed module')\n")
    await writeFile(
      join(installed, "extension.js"),
      `
      import { writeFileSync } from "node:fs"
      writeFileSync(${JSON.stringify(marker)}, ${JSON.stringify(version)})
      export default {
        id: "sample/handbook",
        version: ${JSON.stringify(version)},
        pages: [{ id: "reference", scope: "handbook", file: "@sample/docs-extension/extension.js", sourceRevision: ${JSON.stringify(version)}, title: ${JSON.stringify(title)}, parts: [{ markdown: "Reference." }] }],
      }
    `,
    )
  }
  const request = (...args: string[]) => parseCommand("registry", [...args, "--package", owner])!
  const preview = async () => {
    const response = await execute(root, request("preview", "handbook"), ["read"], false)
    assert.equal(response.status, "ok", JSON.stringify(response.diagnostics))
    return response.result as { file: string; review: string; pin: { module: string } }
  }
  const apply = (review: string) =>
    execute(root, request("apply", "handbook", "--review", review), ["write"], false)
  const build = () => execute(root, { operation: "docs.build" })
  const generated = join(root, "dist/site/content/handbook/reference/index.md")

  await install("1.0.0", "Original handbook", "./wrong.js")
  const mismatch = await execute(root, request("preview", "handbook"), ["read"], false)
  assert.match(mismatch.diagnostics[0]?.message ?? "", /different bytes/)
  await install("1.0.0", "Original handbook")
  const listed = await execute(root, request("list"), ["read"], false)
  assert.deepEqual((listed.result as { entries: unknown[] }).entries, [
    { name: "handbook", kind: "extension", module: specifier },
  ])
  assert.equal((await build()).status, "ok")
  await assert.rejects(readFile(marker), { code: "ENOENT" })
  const plan = await preview()
  assert.equal(plan.file, target)
  assert.equal(plan.pin.module, specifier)
  const applied = await apply(plan.review)
  assert.equal(applied.status, "ok", JSON.stringify(applied.diagnostics))
  await assert.rejects(readFile(marker), { code: "ENOENT" })
  assert.match(
    await readFile(join(root, target), "utf8"),
    /export \{ default \} from "@sample\/docs-extension\/handbook"/,
  )
  const first = await build()
  assert.equal(first.status, "ok", JSON.stringify(first.diagnostics))
  assert.match(await readFile(generated, "utf8"), /Original handbook/)
  const activation = join(root, target)
  const reviewed = await readFile(activation, "utf8")
  await writeFile(activation, reviewed + 'throw Error("Unreviewed activation code")\n')
  assert.equal((await build()).diagnostics[0]?.code, "DOCS_REGISTRY_PIN")
  await writeFile(activation, reviewed.replace(/\n$/, ";\n"))
  assert.equal((await build()).status, "ok")

  await install("1.1.0", "Updated handbook")
  assert.equal((await build()).diagnostics[0]?.code, "DOCS_REGISTRY_PIN")
  assert.equal((await apply(plan.review)).diagnostics[0]?.code, "DOCS_PLAN_STALE")
  assert.equal((await apply((await preview()).review)).status, "ok")
  const updated = await build()
  assert.equal(updated.status, "ok", JSON.stringify(updated.diagnostics))
  assert.match(await readFile(generated, "utf8"), /Updated handbook/)
  await rm(activation)
  assert.equal((await build()).status, "ok")
  await assert.rejects(readFile(generated), { code: "ENOENT" })
})

test("package-mode registry sources stay imported from the package and require reviewed bytes for upgrades and rollback", async (t) => {
  const { spawnSync } = await import("node:child_process")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/registry-package-host-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const owner = "@sample/handbook"
  const installed = join(root, "node_modules", owner)
  await mkdir(installed, { recursive: true })
  await mkdir(join(root, "content/pages/guide"), { recursive: true })
  await writeFile(join(root, "content/pages/guide/start.md"), "# Start\n\nWelcome.")
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  await writeFile(
    join(root, "docs.config.ts"),
    'import {title} from "@sample/handbook/navigation"; export default {site:{title}}',
  )
  const install = async (version: string, title: string) => {
    await writeFile(
      join(installed, "package.json"),
      JSON.stringify({
        name: owner,
        version,
        type: "module",
        exports: { "./navigation": "./nav.js" },
        docsSdkRegistry: {
          navigation: {
            kind: "extension",
            source: "nav.js",
            target: "content/extensions/nav.ts",
            dependencies: ["handbook-data"],
          },
        },
      }),
    )
    await writeFile(join(installed, "nav.js"), "export const title = " + JSON.stringify(title))
  }
  const run = (...args: string[]) =>
    spawnSync(
      process.execPath,
      [resolve("packages/cli/dist/cli.js"), ...args, "--root", root, "--json"],
      { encoding: "utf8" },
    )
  const review = async () => {
    const response = await execute(
      root,
      parseCommand("add", ["source", "navigation", "--package", owner, "--mode", "package"])!,
      ["read"],
      false,
    )
    assert.equal(response.status, "ok", JSON.stringify(response.diagnostics))
    return response.result as {
      file: string
      review: string
      source: string
      previousSource?: string
      dependencies: string[]
    }
  }
  const apply = (digest: string) =>
    execute(
      root,
      parseCommand("upgrade", [
        "source",
        "navigation",
        "--package",
        owner,
        "--mode",
        "package",
        "--apply",
        digest,
      ])!,
      ["write"],
      false,
    )
  const build = async (title: string) => {
    const result = await execute(root, { operation: "docs.build" })
    assert.equal(result.status, "ok", JSON.stringify(result.diagnostics))
    assert.ok(
      (await readFile(join(root, "dist/site/guide/start/index.html"), "utf8")).includes(title),
    )
  }
  await install("1.0.0", "Original handbook")
  const initial = await review()
  assert.deepEqual(initial.dependencies, ["handbook-data"])
  assert.equal((await apply(initial.review)).status, "ok")
  await assert.rejects(readFile(join(root, "content/extensions/nav.ts")), { code: "ENOENT" })
  await build("Original handbook")
  await install("1.1.0", "Second handbook")
  assert.notEqual(run("build").status, 0)
  assert.equal((await apply(initial.review)).diagnostics[0]?.code, "DOCS_PLAN_STALE")
  const next = await review()
  assert.equal(next.previousSource, initial.source)
  assert.ok(next.source.includes("Second handbook"))
  assert.equal((await apply(next.review)).status, "ok")
  await build("Second handbook")
  await install("1.1.0", "Modified without a version change")
  const stale = run("build")
  assert.notEqual(stale.status, 0)
  assert.match(stale.stdout + stale.stderr, /DOCS_REGISTRY_PIN/)
  await install("1.0.0", "Original handbook")
  assert.equal((await apply((await review()).review)).status, "ok")
  await build("Original handbook")
  const file = join(root, initial.file)
  await writeFile(
    file,
    (await readFile(file, "utf8")).replace(
      "content/extensions/nav.ts",
      "content/extensions/local.ts",
    ),
  )
  const conflict = await execute(
    root,
    parseCommand("registry", ["preview", "navigation", "--package", owner, "--mode", "package"])!,
  )
  assert.equal(conflict.diagnostics[0]?.code, "DOCS_WRITE_CONFLICT")
})
