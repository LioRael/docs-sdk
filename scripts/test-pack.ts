import assert from "node:assert/strict"
import { execFileSync, spawn, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises"
import { createServer } from "node:http"
import { once } from "node:events"
import { createInterface } from "node:readline"
import { tmpdir } from "node:os"
import { extname, join, resolve } from "node:path"
import { gzipSync } from "node:zlib"
import type { Manifest } from "@docs-sdk-dev/reader"

import { packedRelease } from "./packed-install.ts"
import { testInstalledExtension } from "./test-installed-extension.ts"
import { checkLensoDocs } from "./check-lenso-docs.ts"

type Chunk = {
  entryPoint?: string
  imports: { path: string; kind: string }[]
  inputs: Record<string, { bytesInOutput: number }>
}

const checkout = process.cwd()
const scratch = await mkdtemp(join(tmpdir(), "docs-sdk-pack-"))
const app = join(scratch, "site")
const headless = join(scratch, "headless")
const packages = [
  "reader",
  "linker",
  "core",
  "typescript",
  "blood",
  "openapi",
  "cli",
  "node",
  "web",
  "solid",
  "site",
]

function run(command: string, args: string[], cwd: string) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  })
}

async function createProject(root: string) {
  await mkdir(root)
  await writeFile(join(root, "package.json"), JSON.stringify({ private: true, type: "module" }))
}

type BuildReport = {
  documents: number
  buildRevision: string
  inventoryRevision: string
  snapshotRevision: string
  directory: string
  serverDirectory: string
}
type CacheCounts = { hits: number; misses: number }
type ReadResult = { buildRevision: string; markdown: string }
type PackageManifest = {
  version: string
  dependencies?: Record<string, string>
  overrides?: Record<string, string>
  scripts: Record<string, string>
}
// Each MCP reply carries the result of one request in the scripted session.
type McpResult = {
  protocolVersion: string
  tools: { annotations: { readOnlyHint: boolean } }[]
  content: { text: string }[]
  contents: unknown
}
type BundleMetafile = {
  inputs: Record<string, unknown>
  outputs: Record<string, Chunk>
}

function docs<T>(root: string, ...args: string[]) {
  return JSON.parse(run(join(root, "node_modules/.bin/docs"), args, root)) as T
}

const disclosure = { scope: "components", id: "disclosure", dimensions: {} }
const callout = { ...disclosure, id: "callout" }

try {
  const release = packedRelease(scratch)
  assert.equal(release.length, 16)
  assert.ok(release.every(({ name }) => name !== "@docs-sdk-dev/editor"))
  for (const pkg of release) {
    const docs = pkg.files.filter(({ path }) => path.startsWith("docs/"))
    assert.ok(
      docs.some(({ path }) => /^docs\/[a-f0-9]{64}\/artifacts\.json$/.test(path)),
      pkg.name,
    )
    assert.ok(docs.reduce((total, { size }) => total + size, 0) < 128 * 1024, pkg.name)
  }
  const packed = release.filter(({ name }) =>
    packages.some((pkg) => name === "@docs-sdk-dev/" + pkg),
  )
  assert.deepEqual(
    packed.map((pkg) => pkg.name).sort(),
    packages.map((name) => "@docs-sdk-dev/" + name).sort(),
  )
  for (const name of ["core", "reader", "linker", "node", "web", "solid", "site"]) {
    const pkg = packed.find((entry) => entry.name === "@docs-sdk-dev/" + name)!
    const guides = pkg.files.filter(({ path }) => path.startsWith("docs/"))
    assert.ok(
      guides.some(({ path }) => path === "docs/index.md"),
      pkg.name,
    )
    if (name === "site")
      for (const path of ["docs/site/authoring.md", "docs/zh-CN/site/authoring.md"])
        assert.ok(
          guides.some((guide) => guide.path === path),
          path,
        )
    assert.ok(
      pkg.files.every(({ path }) => !path.startsWith("skills/")),
      pkg.name,
    )
  }
  const tarballs = new Map(
    packed.map((pkg) => {
      const paths = pkg.files.map((file) => file.path)
      const retired =
        pkg.name === "@docs-sdk-dev/core"
          ? ["document-reader", "reader", "collection-view", "projection-catalog", "artifacts"]
          : pkg.name === "@docs-sdk-dev/solid"
            ? [
                "legacy-site",
                "workbench",
                "agent",
                "anchor-navigation",
                "island-adapter",
                "publication",
                "reference",
                "scroll-spy",
              ]
            : pkg.name === "@docs-sdk-dev/web"
              ? ["index"]
              : []
      for (const name of retired) {
        for (const extension of [".js", ".d.ts"]) {
          assert.ok(
            !paths.includes("dist/" + name + extension),
            pkg.name + " packs retired implementation " + name + extension,
          )
        }
      }
      if (pkg.name === "@docs-sdk-dev/site") {
        // The local server compiles each entry on demand from the installed Site.
        for (const entry of ["workbench", "dev-toolbar", "studio"])
          assert.ok(paths.includes(`assets/${entry}.tsx`))
        assert.ok(paths.includes("assets/toolbar.ts"))
        assert.ok(paths.includes("assets/dev-toolbar.css"))
        assert.ok(paths.includes("assets/studio.css"))
        assert.ok(
          !paths.some((path) => /dist\/(?:workbench|dev-toolbar|studio)-client\./.test(path)),
        )
      }
      if (pkg.name === "@docs-sdk-dev/cli") {
        assert.ok(paths.includes("lenso/extension.toml"))
        assert.ok(
          paths.every((path) => path !== "llms.txt" && !path.startsWith("skills/")),
          "Install product Skills separately",
        )
      }
      for (const path of [
        "LICENSE",
        "README.md",
        "package.json",
        ...(pkg.name === "@docs-sdk-dev/web"
          ? ["dist/runtime.js", "dist/runtime.d.ts"]
          : ["dist/index.js", "dist/index.d.ts"]),
      ])
        assert.ok(paths.includes(path))
      assert.ok(paths.every((path) => !path.startsWith("src/") && !path.endsWith(".tsbuildinfo")))
      return [pkg.name.split("/")[1]!, pkg.file] as const
    }),
  )
  const creator = release.find(({ name }) => name === "create-docs-sdk")
  if (!creator) throw new Error("Missing create-docs-sdk archive.")
  const creatorArchive = creator.file
  assert.ok(
    creator.files.some((file) => file.path === "template/gitignore") &&
      creator.files.some((file) => file.path === "dist/cli.js"),
  )
  const localDependencies = new Map(
    await Promise.all(
      packages.map(async (name) => {
        const pkg = JSON.parse(
          await readFile(join(checkout, "packages", name, "package.json"), "utf8"),
        ) as PackageManifest
        const dependencies = Object.keys(pkg.dependencies ?? {}).flatMap((dependency) =>
          dependency.startsWith("@docs-sdk-dev/") ? [dependency.split("/")[1]!] : [],
        )
        return [name, dependencies] as const
      }),
    ),
  )
  function install(root: string, names: string[]) {
    const closure = new Set([
      ...names,
      ...(names.includes("cli") || names.includes("node") ? ["web"] : []),
    ])
    for (const name of closure)
      for (const dependency of localDependencies.get(name) ?? []) closure.add(dependency)
    return run(
      "npm",
      [
        "install",
        "--no-audit",
        "--no-fund",
        ...[...closure].map((name) => tarballs.get(name)!),
        ...(names.includes("cli") ? [creatorArchive] : []),
        ...(names.includes("site")
          ? [
              "@types/node@22.20.5",
              "@solidjs/vite-plugin@3.0.1",
              "@solidjs/web@2.0.5",
              "@ui-sdk/solid@0.1.0-beta.24",
              "solid-js@2.0.5",
            ]
          : []),
      ],
      root,
    )
  }

  await testInstalledExtension({
    scratch,
    compiler: join(checkout, "node_modules/typescript/bin/tsc"),
    sdkVersion: packed.find(({ name }) => name === "@docs-sdk-dev/core")!.version,
    installSdk: install,
    run,
  })
  if (process.env.DOCS_SDK_LENSO_BIN) {
    const project = join(scratch, "lenso")
    await cp(join(checkout, "examples/lenso-cli/project"), project, { recursive: true })
    install(project, packages)
    await checkLensoDocs(process.env.DOCS_SDK_LENSO_BIN, project)
    console.log(
      "Verified Lenso init, guarded re-initialization, locked build, standalone artifact parity and a live development request.",
    )
  }

  const embedded = join(scratch, "embedded")
  await createProject(embedded)
  install(embedded, ["reader", "core", "web", "solid"])
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
    for (const entry of [
      "@docs-sdk-dev/web",
      "@docs-sdk-dev/core/collection",
      "@docs-sdk-dev/core/reader",
      "@docs-sdk-dev/core/document-reader",
      "@docs-sdk-dev/solid/legacy-site",
      "@docs-sdk-dev/solid/workbench",
      "@docs-sdk-dev/solid/theme-definition",
    ]) {
      await assert.rejects(import(entry), { code: "ERR_PACKAGE_PATH_NOT_EXPORTED" })
    }
    const solid = await import("@docs-sdk-dev/solid")
    const core = await import("@docs-sdk-dev/core")
    for (const name of ["buildSite", "searchFiles", "legacyWorkbench"])
      assert.equal(name in solid, false, name)
    for (const name of ["createReader", "openPinnedReader", "createSemanticLoader"])
      assert.equal(name in core, false, name)

    import { useComposedView } from "@docs-sdk-dev/solid/composition"
    import { createReferenceBehavior } from "@docs-sdk-dev/web/reference"
    assert.equal(typeof useComposedView, "function")
    const runtime = createDocsRuntime({ reader: { manifest: { documents: [] }, readText: async () => "" } })
    assert.deepEqual(await runtime.search("setup"), [])
    assert.deepEqual(await createReferenceBehavior(runtime).resolve({ scope: "help", id: "absent" }), { status: "not-found" })
    assert.equal(runtime.reader.route("/").status, "not-found")
    for (const dependency of ["@ui-sdk/solid", "@docs-sdk-dev/site", "@docs-sdk-dev/cli", "vite"]) {
      assert.throws(() => import.meta.resolve(dependency), { code: "ERR_MODULE_NOT_FOUND" })
    }
  `,
    ],
    embedded,
  )

  await createProject(app)
  install(app, packages)
  const sitePackage = join(app, "node_modules/@docs-sdk-dev/site")
  const siteRelease = JSON.parse(await readFile(join(sitePackage, "package.json"), "utf8")) as {
    version: string
  }
  const siteIndex = await readFile(join(sitePackage, "docs/index.md"), "utf8")
  assert.ok(siteIndex.includes(`(@docs-sdk-dev/site ${siteRelease.version})`))
  assert.ok(siteIndex.includes("(./site/authoring.md)"))
  assert.ok(siteIndex.includes("(./zh-CN/site/authoring.md)"))
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { renderToString } from "@solidjs/web"
    import { Heading } from "@docs-sdk-dev/solid/content"
    import { renderArtifact } from "@docs-sdk-dev/solid/render"
    import { mountContentIslands } from "@docs-sdk-dev/solid/islands"
    assert.match(renderToString(() => Heading.Root({ depth: 2, anchor: "host", children: "Host" })), /id="host"/)
    assert.equal(renderArtifact({ html: "<p>Static</p>" }, { profile: "page" }), "<p>Static</p>")
    assert.equal(typeof mountContentIslands, "function")
  `,
    ],
    app,
  )
  for (const name of packages) {
    const installed = join(app, "node_modules", "@docs-sdk-dev", name)
    assert.equal(
      await realpath(installed),
      join(await realpath(app), "node_modules", "@docs-sdk-dev", name),
    )
  }
  const previewHost = join(app, "context-preview")
  await createProject(previewHost)
  await mkdir(join(previewHost, "content/pages/guide"), { recursive: true })
  await mkdir(join(previewHost, "site"), { recursive: true })
  await writeFile(
    join(previewHost, "site/counter.tsx"),
    "export default function Counter() { return <button>Installed preview</button> }",
  )
  await writeFile(
    join(previewHost, "docs.config.ts"),
    `import { inlineSource } from "@docs-sdk-dev/core/sources";

    import {defineExample, source} from "@docs-sdk-dev/core"
    import {defineConfig} from "@docs-sdk-dev/site/config"
    import {content} from "@docs-sdk-dev/core/content"
    const preview = defineExample({id:"counter", projection:{semantic:()=>[{type:"paragraph",children:[{type:"text",value:"A counter."}]}]}, verify:{build:true}, variants:[{when:{framework:"solid"},
      source:source.module("site/counter.tsx",{export:"default"}), markdown:"Native Solid counter."}]})
    export default defineConfig({examples:[preview],values:{data:{project:{version:"installed-7"}}},
      site:{context:{keys:[{id:"framework",default:"solid"}],grants:{counter:{read:["framework"]}}}},
      collections:[{id:"demo",scope:"reference",from: inlineSource(() => [{id:"preview",title:"Preview",data:{}}]),
        template:{id:"demo",source:"docs.config.ts",sections:[{id:"example",build:()=>content.example("counter")}]}}]})
  `,
  )
  await writeFile(
    join(previewHost, "content/pages/guide/preview.md"),
    "# Installed preview\n\nVersion {{data.project.version}}.\n\n:::example counter\n:::\n",
  )
  const previewCLI = join(app, "node_modules/.bin/docs")
  assert.equal(JSON.parse(run(previewCLI, ["build"], previewHost)).documents, 2)
  const verification = JSON.parse(
    run(
      previewCLI,
      ["verify-examples", "--example", "counter", "--allow-execute", "--json"],
      previewHost,
    ),
  ) as {
    status: string
    examples: { id: string; checks: { kind: string; status: string }[] }[]
  }
  assert.equal(verification.status, "pass")
  assert.deepEqual(
    verification.examples.map((example) => [
      example.id,
      ...example.checks.map((check) => [check.kind, check.status]),
    ]),
    [["counter", ["build", "passed"]]],
  )
  for (const route of ["guide/preview", "reference/preview"]) {
    const html = await readFile(join(previewHost, "dist/site", route, "index.html"), "utf8")
    assert.match(html, /<button[^>]*>Installed preview<\/button>/)
    // A generated page may still derive its SEO metadata from the portable projection.
    assert.doesNotMatch(html.slice(html.indexOf("<body")), /Native Solid counter/)
    assert.match(html, /data-docs-example-variants/)
    const markdown = await readFile(
      join(previewHost, "dist/site/content", route, "index.md"),
      "utf8",
    )
    assert.match(markdown, /Native Solid counter/)
  }
  assert.match(
    await readFile(join(previewHost, "dist/site/content/guide/preview/index.md"), "utf8"),
    /Version installed-7/,
  )
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import {createContextStore,dynamicContent} from "@docs-sdk-dev/core/context"
    import {defineIslandAdapter,createIslandLoader} from "@docs-sdk-dev/web/island-adapter"
    const store=createContextStore([{id:"framework",default:"solid"},{id:"radius",default:8}])
    const scope=store.scope({values:{framework:"vue"},locked:["framework"]})
    const bridge=scope.bridge({read:["framework","radius"],write:["radius"]})
    const seen=[]
    const projection=dynamicContent(c=>({schemaVersion:1,blocks:[{type:"codeBlock",value:c.get("framework")+" "+c.get("radius")}]}))
    const stop=projection.subscribe(bridge,tree=>seen.push(tree.blocks[0].value))
    bridge.set("radius",12);stop();assert.deepEqual(seen,["vue 8","vue 12"])
    assert.equal(store.get("radius"),8)
    assert.throws(()=>bridge.set("framework","react"),/unauthorized/i)
    assert.equal(typeof createIslandLoader(defineIslandAdapter({id:"host",mount:()=>({dispose(){}})}),async()=>({})), "function")
  `,
    ],
    previewHost,
  )
  const sourceHost = join(app, "source-contract")
  await createProject(sourceHost)
  await mkdir(join(sourceHost, "guides"))
  await writeFile(
    join(sourceHost, "guides/install.md"),
    "# Install\n\nRead the [options](./options.doc.json).",
  )
  await writeFile(
    join(sourceHost, "guides/options.doc.json"),
    JSON.stringify({
      kind: "document",
      schemaVersion: 2,
      title: "Options",
      blocks: [{ blockId: "primary", type: "markdown", value: "Native structured content." }],
    }),
  )
  await writeFile(
    join(sourceHost, "button.tsx"),
    'throw Error("must not execute"); export const Button = (p: { label: string }) => <button>{p.label}</button>',
  )
  await writeFile(
    join(sourceHost, "docs.config.ts"),
    `
    import { defineCollection, files } from "@docs-sdk-dev/core/authoring"
    import { components } from "@docs-sdk-dev/typescript"
    import { defineConfig } from "@docs-sdk-dev/site/config"
    const ui = components({ entry: "button.tsx" })
    export default defineConfig({ sources: [ui], collections: [
      defineCollection({ id: "guide", from: files("guides/**/*") }),
      defineCollection({ id: "catalog", from: ui }),
    ] })
  `,
  )
  run(
    process.execPath,
    [
      resolve("node_modules/typescript/bin/tsc"),
      "--noEmit",
      "--strict",
      "--skipLibCheck",
      "--module",
      "NodeNext",
      "--target",
      "ES2023",
      "docs.config.ts",
    ],
    sourceHost,
  )
  const sourceCli = join(app, "node_modules/.bin/docs")
  assert.equal(JSON.parse(run(sourceCli, ["build"], sourceHost)).documents, 2)
  const sourceManifest = JSON.parse(
    await readFile(join(sourceHost, "dist/site/manifest.json"), "utf8"),
  ) as Manifest
  assert.deepEqual(sourceManifest.documents.map((doc) => doc.route).sort(), [
    "/guide/install/",
    "/guide/options/",
  ])
  assert.match(
    await readFile(join(sourceHost, "dist/site/guide/install/index.html"), "utf8"),
    /href="\/guide\/options\/"/,
  )
  const sourceFact = JSON.parse(
    run(sourceCli, ["entity", "prop:components/button#label"], sourceHost),
  ) as { status: string }
  assert.equal(sourceFact.status, "found")
  await rm(sourceHost, { recursive: true })

  await cp(join(checkout, "starter/docs.config.ts"), join(app, "docs.config.ts"))
  await cp(join(checkout, "starter/content"), join(app, "content"), { recursive: true })
  await cp(join(checkout, "apps/playground/site"), join(app, "site"), { recursive: true })
  await cp(join(checkout, "apps/playground/content/templates"), join(app, "content/templates"), {
    recursive: true,
  })
  // A file under content/pages is a page without registration.
  await writeFile(
    join(app, "content/pages/guide/deploy.md"),
    "# Deploy\n\n## Hosting\n\nServe the generated static files.\n",
  )
  run(
    process.execPath,
    [
      resolve("node_modules/typescript/bin/tsc"),
      "--noEmit",
      "--strict",
      "--module",
      "NodeNext",
      "--target",
      "ES2023",
      "--lib",
      "ES2023,DOM,ESNext.Disposable",
      "docs.config.ts",
    ],
    app,
  )

  const before = docs<BuildReport>(app, "build")
  assert.equal(before.documents, 4)
  const output = join(app, "dist/site")
  const current = await realpath(output)
  const initial = docs<{
    template: { source: string }
    effectiveOrder: string[]
    binding: unknown
    snapshot: string
  }>(app, "template", "inspect", "components")
  assert.equal(initial.template.source, "@docs-sdk-dev/solid/component-reference")
  assert.ok(initial.effectiveOrder.indexOf("examples") < initial.effectiveOrder.indexOf("props"))

  const plan = docs<{
    status: string
    planId: string
    validation: { requiredTargets: string[] }
    impact: { changed: number }
    preconditions: { toolchainRevision: string }
  }>(
    app,
    "plan",
    JSON.stringify({
      schemaVersion: 1,
      binding: initial.binding,
      expectedSnapshot: initial.snapshot,
      operation: { type: "section.move", section: "props", before: "examples" },
    }),
  )
  assert.equal(plan.status, "ready")
  assert.deepEqual(plan.validation.requiredTargets, [
    "web",
    "markdown",
    "manifest",
    "semantic",
    "search",
  ])
  assert.equal(plan.impact.changed, 2)
  const lockPath = join(app, "package-lock.json")
  const lockfile = await readFile(lockPath)
  assert.equal(
    plan.preconditions.toolchainRevision,
    createHash("sha256").update(lockfile).digest("hex"),
  )
  await writeFile(lockPath, Buffer.concat([lockfile, Buffer.from("\n")]))
  const rows: { path: string; revision: string }[] = []
  let nextOffset: number | null = 0
  do {
    const page: {
      snapshot: string
      rows: { path: string; revision: string }[]
      nextOffset: number | null
    } = docs(app, "plan-inputs", plan.planId, String(nextOffset), "10", "--no-project-code")
    assert.equal(page.snapshot, initial.snapshot)
    rows.push(...page.rows)
    nextOffset = page.nextOffset
  } while (nextOffset !== null)
  assert.equal(
    rows.find((row) => row.path === "package-lock.json")?.revision,
    plan.preconditions.toolchainRevision,
  )
  const apply = () => docs<{ status: string }>(app, "apply", plan.planId)
  const stale = spawnSync(join(app, "node_modules/.bin/docs"), ["apply", plan.planId], {
    cwd: app,
    encoding: "utf8",
  })
  assert.equal(stale.status, 1)
  const [diagnostic] = (
    JSON.parse(stale.stderr) as { diagnostics: { code: string; source: string }[] }
  ).diagnostics
  assert.equal(diagnostic.code, "DOCS_PLAN_STALE")
  assert.equal(diagnostic.source, "package-lock.json")
  await writeFile(lockPath, lockfile)
  assert.deepEqual(apply(), { status: "applied", sourceApplied: true, artifactsPublished: false })
  assert.equal(await realpath(output), current)
  assert.equal(apply().status, "already_current")
  const after = docs<BuildReport>(app, "build")
  assert.notEqual(after.buildRevision, before.buildRevision)
  const manifest = JSON.parse(await readFile(join(output, "manifest.json"), "utf8")) as Manifest
  assert.equal(manifest.buildRevision, after.buildRevision)
  for (const identity of [disclosure, callout]) {
    const doc = manifest.documents.find(
      (page) => page.identity.scope === identity.scope && page.identity.id === identity.id,
    )!
    const sections = doc.sections.map((section) => section.id)
    assert.ok(sections.includes("props") && sections.includes("examples"))
    assert.ok(sections.indexOf("props") < sections.indexOf("examples"))
    const html = await readFile(join(output, doc.route, "index.html"), "utf8")
    assert.deepEqual(
      [...html.matchAll(/<section id="([^"]+)"/g)].map((match) => match[1]),
      sections,
    )
    assert.match(html, /data-docs-example=/)
    const markdown = await readFile(join(output, doc.markdown), "utf8")
    assert.deepEqual(
      [...markdown.matchAll(/^## (.+)$/gm)].map((match) => match[1]),
      doc.sections.flatMap((section) => section.title ?? []),
    )
  }

  const mdxFile = "content/pages/guide/maintenance.mdx"
  const originalMdx = [
    "# Maintenance",
    "",
    "<Callout type='info' title='Maintenance window'>",
    "",
    "Existing sessions stay open.",
    "",
    "</Callout>",
    "",
    "See the service calendar.",
    "",
  ].join("\r\n")
  await writeFile(join(app, mdxFile), originalMdx)
  const mdxBaseline = docs<BuildReport>(app, "build")
  const inspected = docs<{ elements: { offset: number }[]; revision: string }>(
    app,
    "mdx-inspect",
    JSON.stringify({ file: mdxFile }),
    "--no-project-code",
  )
  assert.equal(inspected.elements.length, 1)
  const edit = {
    type: "mdx.attribute",
    component: "Callout",
    offset: inspected.elements[0].offset,
    name: "title",
    expected: "Maintenance window",
    value: "Scheduled maintenance",
  }
  const preview = docs<{
    preview: { html: string; markdown: string }
    candidateRevision: string
  }>(app, "mdx", mdxFile, JSON.stringify(edit), inspected.revision, "--no-project-code")
  assert.match(preview.preview.html, /Scheduled maintenance/)
  assert.match(preview.preview.markdown, /Scheduled maintenance/)
  const reviewed = {
    file: mdxFile,
    edit,
    expectedRevision: inspected.revision,
    candidateRevision: preview.candidateRevision,
  }
  const applyMdx = () =>
    docs<{ status: string }>(app, "mdx-apply", JSON.stringify(reviewed), "--no-project-code")
  assert.equal(applyMdx().status, "applied")
  assert.equal(
    await readFile(join(app, mdxFile), "utf8"),
    originalMdx.replace("Maintenance window", "Scheduled maintenance"),
  )
  assert.equal(applyMdx().status, "already_current")
  const maintenance = { scope: "guide", id: "maintenance" }
  const publishedBeforeEdit = docs<ReadResult>(app, "read", JSON.stringify(maintenance))
  assert.equal(publishedBeforeEdit.buildRevision, mdxBaseline.buildRevision)
  assert.match(publishedBeforeEdit.markdown, /Maintenance window/)

  const rebuilt = docs<BuildReport>(app, "build")
  assert.notEqual(rebuilt.buildRevision, mdxBaseline.buildRevision)
  const published = docs<{ inventoryRevision: string }>(app, "verify")
  const updatedManifest = JSON.parse(
    await readFile(join(output, "manifest.json"), "utf8"),
  ) as Manifest
  const edited = updatedManifest.documents.find(
    (doc) => doc.identity.scope === maintenance.scope && doc.identity.id === maintenance.id,
  )!
  assert.match(
    await readFile(join(output, edited.route, "index.html"), "utf8"),
    /Scheduled maintenance/,
  )
  const publishedMarkdown = await readFile(join(output, edited.markdown), "utf8")
  assert.match(publishedMarkdown, /Scheduled maintenance/)
  assert.doesNotMatch(publishedMarkdown, /Maintenance window/)
  const pinnedUri =
    "docs://site/" + edited.markdown + "?inventoryRevision=" + published.inventoryRevision

  const readerOnly = join(scratch, "reader-only")
  await createProject(readerOnly)
  const readerInstallStart = performance.now()
  install(readerOnly, ["reader"])
  const readerPackage = join(readerOnly, "node_modules/@docs-sdk-dev/reader")
  const readerRelease = JSON.parse(
    await readFile(join(readerPackage, "package.json"), "utf8"),
  ) as PackageManifest
  const readerManual = await readFile(join(readerPackage, "docs/index.md"), "utf8")
  assert.ok(readerManual.includes(`(@docs-sdk-dev/reader ${readerRelease.version})`))
  assert.ok(readerManual.includes("(./sdk/reader.md)"))
  const readerInstallMs = Math.round(performance.now() - readerInstallStart)
  const installed = JSON.parse(await readFile(join(readerOnly, "package-lock.json"), "utf8")) as {
    packages: Record<string, unknown>
  }
  assert.deepEqual(Object.keys(installed.packages).sort(), [
    "",
    "node_modules/@docs-sdk-dev/reader",
  ])
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { createHash } from "node:crypto"
    import { readFile } from "node:fs/promises"
    import { join } from "node:path"
    const start = performance.now()
    const { openDocs, openPinnedReader, createSemanticReader } = await import("@docs-sdk-dev/reader")
    const importMs = performance.now() - start
    const { discoverDocumentation } = await import("@docs-sdk-dev/reader/node")
    const own = await discoverDocumentation(process.cwd(), "@docs-sdk-dev/reader")
    assert.equal(own.status, "opened")
    for (const [locale, path] of [["en", "sdk/reader.md"], ["zh-CN", "zh-CN/sdk/reader.md"]]) {
      const setup = await own.readExport("setup", { locale })
      assert.equal(setup.status, "exact")
      assert.equal(setup.identity.dimensions.locale, locale)
      assert.equal(setup.value.markdown, await readFile(join(own.directory,"docs",path),"utf8"))
    }
    assert.equal((await own.readExport("unknown")).status, "not-found")
    const reads = []
    const host = {
      readBytes(path) { reads.push(path); return readFile(join(process.argv[1], path)) },
      sha256(bytes) { return createHash("sha256").update(bytes).digest("hex") },
    }
    const publication = await openPinnedReader(process.argv[2], host)
    const page = publication.manifest.documents.find(document => document.identity.id === "deploy")
    const section = page.sections.find(section => section.headings?.some(heading => heading.id === "hosting"))
    const queryStart = performance.now()
    const result = await publication.reader.read(page.identity, section.id, "hosting")
    assert.match(result.markdown, /Serve the generated static files/)
    assert.deepEqual(reads, ["artifacts.json", "manifest.json", section.markdown])
    console.log(JSON.stringify({ recipe: "standalone-heading", importMs, headingQueryMs: performance.now() - queryStart,
      rssBytes: process.memoryUsage().rss, filesRead: reads.length }))
    const scoped = (await openDocs({ revision: process.argv[2], host })).withContext(page.identity.dimensions)
    const id = page.identity.scope + "/" + page.identity.id
    const scopedRead = await scoped.read(id, { section: section.id })
    assert.equal(scopedRead.status, "exact")
    assert.match(scopedRead.value.markdown, /Serve the generated static files/)
    assert.ok((await scoped.search("deploy")).length)
    const { composeView } = await import("@docs-sdk-dev/reader/composition")
    const fact = (id, blocks) => ({ id, type: "fragment", variants: [{ variantId: id, context: {}, revision: "v1",
      provenance: [], data: { schemaVersion: 1, blocks } }] })
    const view = composeView({ id: "embedded", document: "fragment:wrapper", context: {} },
      createSemanticReader({ schemaVersion: 1, relations: [], entities: [
        fact("fragment:wrapper", [{ type: "include", target: "fragment:guide" }]),
        fact("fragment:guide", [{ type: "markdown", value: result.markdown }]),
      ] }))
    assert.equal(view.content.blocks[0].value, result.markdown)
    assert.deepEqual(view.dependencies.map(dep => dep.entity), ["fragment:wrapper", "fragment:guide"])
  `,
      output,
      published.inventoryRevision,
    ],
    readerOnly,
  )
    .trim()
    .split("\n")
    .forEach((line) => console.log(line))
  await writeFile(
    join(readerOnly, "entry.mjs"),
    'export { openPinnedReader } from "@docs-sdk-dev/reader"',
  )
  run(
    "bun",
    ["build", "--target=browser", "--minify", "entry.mjs", "--outfile=browser.js"],
    readerOnly,
  )
  const readerBundle = await readFile(join(readerOnly, "browser.js"))
  assert.ok(gzipSync(readerBundle).length <= 8192, "pinned browser reader exceeds 8 KiB compressed")
  console.log(
    JSON.stringify({
      recipe: "standalone-install",
      transitivePackages: 0,
      installMs: readerInstallMs,
      tarballBytes: (await stat(tarballs.get("reader")!)).size,
      browserBytes: readerBundle.length,
      browserGzipBytes: gzipSync(readerBundle).length,
    }),
  )
  install(readerOnly, ["linker"])
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { resolveModuleImports } from "@docs-sdk-dev/linker"
    assert.equal(typeof resolveModuleImports, "function")
    assert.throws(() => import.meta.resolve("@docs-sdk-dev/core"), { code: "ERR_MODULE_NOT_FOUND" })
  `,
    ],
    readerOnly,
  )
  await createProject(headless)
  const coreInstallStart = performance.now()
  install(headless, ["reader", "core"])
  const coreInstallMs = Math.round(performance.now() - coreInstallStart)
  const headlessWeb = join(scratch, "headless-web")
  await createProject(headlessWeb)
  install(headlessWeb, ["reader", "core", "web"])
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { createCompiler, createManifest } from "@docs-sdk-dev/core"
    import { createDocs } from "@docs-sdk-dev/web/application"
    import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
    import { defineTutorial, tutorialGuide } from "@docs-sdk-dev/core/tutorial"
    import { createTutorialSession } from "@docs-sdk-dev/web/tutorial"
    const file = "content/pages/index.md"
    const exercise = defineTutorial({
      id: "first", revision: "1", title: "First page", files: { [file]: "# Start" },
      steps: [{ id: "intro", title: "Intro", file, instruction: "Write an intro.",
        solution: "# Start\\n\\nWelcome.", checks: [{ contains: "Welcome." }] }],
    })
    const tutorial = createTutorialSession(exercise)
    assert.equal((await tutorial.start()).passed, false)
    tutorial.useSolution()
    assert.equal((await tutorial.run()).passed, true)
    assert.match(tutorialGuide(exercise), /docs-expect/)
    tutorial.dispose()
    const identity = { scope: "help", id: "installation" }
    const compiler = createCompiler(async () => ({
      text: "## Check the version\\n\\nRun the version command first.",
      revision: "input",
    }))
    const document = await compiler.page({ ...identity, title: "Installation", file: "guide.md" })
    const manifest = createManifest([document], "fixture")
    const publication = createCompiledPublication({ manifest, documents: [document] })
    const docs = createDocs({ publication, host: {
      access: (request, view) =>
        request.headers.get("x-fixture-member") === "member" ? { publication: view } : null,
    } })
    const anonymous = await docs.forRequest(new Request("https://docs.invalid/"))
    assert.equal(anonymous.resolvePage({ identity }).status, "denied")
    anonymous.dispose()
    const member = await docs.forRequest(new Request("https://docs.invalid/", {
      headers: { "x-fixture-member": "member" },
    }))
    try {
      const page = member.resolvePage({ identity })
      assert.equal(page.status, "exact")
      assert.equal(page.toJSON().document.title, "Installation")
      assert.match((await page.read("body", { heading: "check-the-version" })).markdown, /version command/)
    } finally {
      member.dispose()
    }
    for (const name of ["@docs-sdk-dev/site", "@docs-sdk-dev/solid", "react", "vite"])
      assert.throws(() => import.meta.resolve(name), { code: "ERR_MODULE_NOT_FOUND" })
  `,
    ],
    headlessWeb,
  )
  const installedCore = join(headless, "node_modules/@docs-sdk-dev/core")
  const coreReadme = await readFile(join(installedCore, "README.md"), "utf8")
  const handoffSection = coreReadme.split("\n## Run a shift handoff board\n")[1]?.split("\n## ")[0]
  const handoff = handoffSection?.match(/^```js\n([\s\S]+?)^```$/m)?.[1]
  assert.ok(handoff, "the published Core README contains the executable handoff recipe")
  await writeFile(join(headless, "handoff.mjs"), handoff)
  const handoffStart = performance.now()
  const board = JSON.parse(run(process.execPath, ["handoff.mjs"], headless)) as {
    html: string
    markdown: string
    losses: unknown[]
  }[]
  const handoffRunMs = Math.round(performance.now() - handoffStart)
  assert.equal(board.length, 1)
  assert.match(board[0].html, /Vérifiez le <strong>liquide de refroidissement<\/strong>/)
  assert.equal(board[0].markdown.trim(), "Vérifiez le **liquide de refroidissement**.")
  assert.deepEqual(board[0].losses, [])
  run(
    "bun",
    [
      "build",
      "--target=browser",
      "--minify",
      "handoff.mjs",
      "--outfile=handoff-bundle.js",
      "--metafile=handoff-build.json",
    ],
    headless,
  )
  const handoffChunks = (
    JSON.parse(await readFile(join(headless, "handoff-build.json"), "utf8")) as BundleMetafile
  ).outputs
  assert.ok(
    !Object.values(handoffChunks).some((chunk) =>
      Object.entries(chunk.inputs).some(
        ([path, input]) =>
          input.bytesInOutput > 0 &&
          /node_modules\/(?:acorn(?:-jsx)?|remark-mdx|micromark-extension-mdx[^/]*)\//.test(path),
      ),
    ),
    "a Markdown-only consumer must not bundle the MDX parser",
  )
  const handoffBundle = await readFile(join(headless, "handoff-bundle.js"))
  console.log(
    JSON.stringify({
      recipe: "shift-handoff",
      sourceLines: handoff.trimEnd().split("\n").length,
      coreInstallMs,
      runMs: handoffRunMs,
      coreTarballBytes: (await stat(tarballs.get("core")!)).size,
      browserBundleBytes: handoffBundle.length,
      browserBundleGzipBytes: gzipSync(handoffBundle).length,
    }),
  )
  await writeFile(
    join(headless, "theme.ts"),
    `import { resolveTheme } from "@docs-sdk-dev/core/theme"
    export const accent: string = resolveTheme({ tokens: { colors: { accent: "#456" } } }).dark.colors.accent`,
  )
  await writeFile(
    join(headless, "tsconfig.theme.json"),
    JSON.stringify({
      files: ["theme.ts"],
      compilerOptions: {
        strict: true,
        noEmit: true,
        module: "NodeNext",
        lib: ["ES2023"],
        types: [],
      },
    }),
  )
  run(
    process.execPath,
    [resolve("node_modules/typescript/bin/tsc"), "-p", "tsconfig.theme.json"],
    headless,
  )
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { parseContentMdx, projectContent } from "@docs-sdk-dev/core/content"
    import { resolveTheme } from "@docs-sdk-dev/core/theme"
    assert.equal(resolveTheme().preset, "default")
    const mdx = parseContentMdx("<Callout>\\nRead the notice.\\n</Callout>")
    assert.match(projectContent(mdx.content).markdown, /Read the notice/)
    assert.equal(mdx.losses[0].kind, "mdx-component")
    for (const id of ["solid-js", "@ui-sdk/core", "@docs-sdk-dev/solid", "@docs-sdk-dev/site", "@docs-sdk-dev/cli", "vite"])
      assert.throws(() => import.meta.resolve(id), { code: "ERR_MODULE_NOT_FOUND" })
  `,
    ],
    headless,
  )
  await writeFile(
    join(headless, "native.mjs"),
    'export { parseContentJson } from "@docs-sdk-dev/core/content-json"',
  )
  run(
    "bun",
    [
      "build",
      "--target=browser",
      "--minify",
      "native.mjs",
      "--outfile=native-bundle.js",
      "--metafile=native-build.json",
    ],
    headless,
  )
  const graph = JSON.parse(
    await readFile(join(headless, "native-build.json"), "utf8"),
  ) as BundleMetafile
  assert.ok(Object.keys(graph.inputs).some((path) => path.includes("jsonc-parser")))
  assert.ok(
    !Object.keys(graph.inputs).some((path) =>
      /(?:^|\/)markdown\.js$|node_modules\/(?:unified|remark[^/]*)\//.test(path),
    ),
    "native JSON decoding must not load the Markdown compiler",
  )
  await writeFile(
    join(headless, "pinned.mjs"),
    'export { openPinnedReader } from "@docs-sdk-dev/reader"',
  )
  run(
    "bun",
    [
      "build",
      "--target=browser",
      "--minify",
      "--splitting",
      "pinned.mjs",
      "--outdir=pinned",
      "--metafile=pinned.json",
    ],
    headless,
  )
  const chunks = (
    JSON.parse(await readFile(join(headless, "pinned.json"), "utf8")) as BundleMetafile
  ).outputs
  assert.ok(Object.values(chunks).some(({ entryPoint }) => entryPoint === "pinned.mjs"))
  for (const chunk of Object.values(chunks))
    for (const [path, input] of Object.entries(chunk.inputs))
      if (input.bytesInOutput > 0)
        assert.doesNotMatch(
          path,
          /(?:^|\/)(?:markdown-parser\.js$|(?:remark-parse|micromark|unified)\/)/,
          "Indexed heading reads use publication offsets and require no Markdown parser",
        )
  const artifactRoot = join(headless, "dist/site")
  await cp(await realpath(output), artifactRoot, { recursive: true })
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { readFile } from "node:fs/promises"
    import { verifyStoreCapabilities } from "@docs-sdk-dev/core/testing"
    import { createMemoryContentStore } from "@docs-sdk-dev/core/edit"
    import { createHash } from "node:crypto"
    const fixture = () => createMemoryContentStore(text => createHash("sha256").update(text).digest("hex"))
    assert.deepEqual(await verifyStoreCapabilities(fixture), { drafts: true, atomicDrafts: true, publication: true })
    import { parseContentJson } from "@docs-sdk-dev/core/content-json"
    assert.deepEqual(parseContentJson('{"schemaVersion":1,"blocks":[]}').ranges, [])
    import { parseContentMarkdown, parseContentMdx, projectContent, upgradeContentBlocks } from "@docs-sdk-dev/core/content"
    const note = parseContentMdx('<Notice title="Hours">\\n\\nOpen daily.\\n\\n</Notice>', { aliases: new Map([["Notice", "Callout"]]) })
    assert.match(projectContent(note.content).markdown, /Hours[\\s\\S]*Open daily/)
    assert.deepEqual(projectContent(parseContentJson(JSON.stringify(note.content)).content).losses, note.losses)
    assert.deepEqual(upgradeContentBlocks(note.content, new Map()), note.content)
    assert.match(projectContent(parseContentMarkdown("Hello **Docs**").content).html, new RegExp("<strong>Docs</strong>"))
    import { auditReferenceCoverage } from "@docs-sdk-dev/core"
import { createSemanticLoader } from "@docs-sdk-dev/reader"
    import { createReader } from "@docs-sdk-dev/reader"
    assert.throws(() => import.meta.resolve("solid-js"), { code: "ERR_MODULE_NOT_FOUND" })
    const root = new URL("./dist/site/", import.meta.url)
    const manifest = JSON.parse(await readFile(new URL("manifest.json", root), "utf8"))
    const reads = []
    const reader = createReader(manifest, url => {
      reads.push(url)
      return readFile(new URL(url, root), "utf8")
    })
    const section = await reader.read(${JSON.stringify(disclosure)}, "props")
    assert.match(section.markdown, /Required/)
    assert.equal(reads.length, 1)
    assert.equal(await reader.read(${JSON.stringify(disclosure)}, "missing"), null)
    assert.equal(reads.length, 1)
    const deployed = manifest.documents.find(page => page.identity.id === "deploy")
    const nested = deployed.sections.find(section => section.headings?.some(heading => heading.id === "hosting"))
    const excerpt = await reader.read(deployed.identity, nested.id, "hosting")
    assert.match(excerpt.markdown, /Serve the generated static files/)
    const semantic = createSemanticLoader(manifest.semantic, url => readFile(new URL(url, root), "utf8"))
    const [coverage] = await auditReferenceCoverage(semantic, ["component:components/disclosure"], [{
      route: "/host/help", references: [{ object: "component:components/disclosure" }],
    }])
    assert.equal(coverage.status, "documented")
    assert.deepEqual(coverage.citations, [{ route: "/host/help", status: "unpinned" }])
    const props = await semantic.relations("component:components/disclosure", { type: "contains" })
    assert.ok(props.length > 0)
    const prop = await semantic.resolve(props[0].target, ${JSON.stringify(disclosure)}.dimensions ?? {})
    assert.equal(prop.status, "exact")
    assert.equal(prop.value.provenance[0].source, "site/disclosure.tsx")
  `,
    ],
    headless,
  )
  install(headless, ["typescript", "openapi", "blood"])
  await cp(
    join(checkout, "apps/playground/content/api/components.openapi.json"),
    join(headless, "components.openapi.json"),
  )
  await cp(join(checkout, "apps/playground/site/disclosure.tsx"), join(headless, "disclosure.tsx"))
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { readFile } from "node:fs/promises"
    import { componentEntities, extractComponent } from "@docs-sdk-dev/typescript"
    assert.throws(() => import.meta.resolve("solid-js"), { code: "ERR_MODULE_NOT_FOUND" })
    const read = async path => ({ text: await readFile(path, "utf8"), revision: "r" })
    const { defineSource } = await import("@docs-sdk-dev/core/sources")
    const string = { "~standard": { version: 1, vendor: "installed-fixture", validate: value =>
      typeof value === "string" ? { value } : { issues: [{ message: "Expected text" }] } } }
    const makeSource = defineSource({
      id: "installed-source", options: string, record: string,
      async load(path, ctx) {
        return { records: [{ id: "component", source: path, data: (await ctx.read(path)).text }] }
      },
    })
    const host = { read, scope: "consumer" }
    const { records: [record] } = await makeSource("disclosure.tsx").load(host)
    assert.equal(record.data, await readFile("disclosure.tsx", "utf8"))
    await assert.rejects(makeSource(17).load(host), { code: "DOCS_SOURCE_INVALID" })
    const component = await extractComponent(read, { source: "disclosure.tsx", export: "Disclosure" })
    assert.deepEqual(component.props.map(prop => prop.name), ["title", "children", "defaultOpen"])
    const { entities } = componentEntities(component, { id: "component:components/disclosure" })
    assert.equal(entities.filter(entity => entity.type === "prop").length, 3)
    const { blood, bloodEntities } = await import("@docs-sdk-dev/blood")
    const { captureBlood } = await import("@docs-sdk-dev/blood/capture")
    assert.equal(typeof captureBlood, "function")
    const lib = await blood("std.sig").load({ scope: "std", read: async () => ({
      text: "fn std.text.trim(s: str) -> str", revision: "v1"
    }) })
    assert.equal(bloodEntities(lib.records[0].data, { scope: "std" })[1].id, "symbol:std/std.text.trim")
    const { extractOpenApi, openApiEntities } = await import("@docs-sdk-dev/openapi")
    const api = await extractOpenApi(read, "components.openapi.json")
    assert.deepEqual(api.operations.map(operation => operation.operationId), ["listComponents", "getComponent", "updateComponent"])
    const catalog = await extractOpenApi(async () => ({ text: JSON.stringify({ openapi: "3.1.0", components: {
      schemas: { Standalone: { properties: { name: { type: "string" } } } } } }), revision: "catalog-1" }), "catalog.json")
    assert.deepEqual(openApiEntities(catalog, { scope: "types" }).map(entity => entity.id),
      ["schema:types/Standalone", "field:types/Standalone#name"])
  `,
    ],
    headless,
  )
  install(headless, ["cli"])
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    assert.throws(() => import.meta.resolve("@docs-sdk-dev/solid"), { code: "ERR_MODULE_NOT_FOUND" })
    assert.throws(() => import.meta.resolve("vite"), { code: "ERR_MODULE_NOT_FOUND" })
  `,
    ],
    headless,
  )
  const guide = docs<ReadResult>(
    headless,
    "read",
    JSON.stringify({ scope: "guide", id: "deploy", dimensions: {} }),
  )
  assert.match(guide.markdown, /Serve the generated static files/)
  const migrationDir = join(checkout, "skills/docs-site/references")
  const migrationWorkflow = await readFile(join(migrationDir, "migrate.md"), "utf8")
  assert.ok(migrationWorkflow.includes("planRevision"))
  assert.ok(migrationWorkflow.includes('--write --expected-plan "$revision"'))
  for (const framework of [
    "fumadocs",
    "mintlify",
    "docusaurus",
    "starlight",
    "vitepress",
    "nextra",
    "gitbook",
    "lenso",
  ]) {
    const sourceNotes =
      framework === "gitbook" || framework === "lenso"
        ? migrationWorkflow
        : await readFile(join(migrationDir, `migrate-${framework}.md`), "utf8")
    const command = sourceNotes.match(
      new RegExp("docs migrate " + framework + " [^`\\n]+? --preview"),
    )?.[0]
    assert.ok(command, framework)
    const args = command.split(" ").slice(1)
    assert.equal(args[1], framework)
    assert.equal(args.at(-1), "--preview")
    assert.ok(!args.includes("--write"))
    const project = join(scratch, "migration-" + framework)
    const directory = join(project, args[2]!)
    if (framework === "gitbook") {
      await mkdir(directory, { recursive: true })
      await writeFile(join(directory, "README.md"), "# Intro\n\nTry it.\n")
      await writeFile(join(directory, "SUMMARY.md"), "# Contents\n\n* [Intro](README.md)\n")
    } else if (framework === "lenso") {
      await mkdir(join(directory, "docs/manual"), { recursive: true })
      await writeFile(join(directory, "docs.config.ts"), 'export default { title: "Manual" }\n')
      await writeFile(join(directory, "docs/manual/guide.md"), "# Guide\n\nTry it.\n")
    } else if (framework === "fumadocs") {
      await mkdir(directory, { recursive: true })
      await writeFile(
        join(directory, "guide.mdx"),
        "# Portable guide\n\n## Install\n\nRead the guide.\n",
      )
    } else {
      const fixture = join(checkout, "tests/fixtures/framework-migrations", framework, "project")
      await cp(
        fixture,
        framework === "mintlify" || framework === "vitepress" ? directory : project,
        { recursive: true },
      )
      for (const path of await readdir(project, { recursive: true })) {
        if (path.endsWith(".fixture"))
          await rename(join(project, path), join(project, path.slice(0, -8)))
      }
    }
    const executable = join(headless, "node_modules/.bin/docs")
    const plan = JSON.parse(run(executable, args, project)) as {
      summary: { ready: number }
      planRevision: string
      target: string
      files: { path: string; text: string }[]
    }
    assert.ok(plan.summary.ready > 0, framework)
    assert.ok(plan.planRevision, framework)
    run(
      executable,
      [...args.slice(0, -1), "--write", "--expected-plan", plan.planRevision],
      project,
    )
    for (const file of plan.files) {
      assert.equal(
        await readFile(join(project, plan.target, file.path), "utf8"),
        file.text,
        file.path,
      )
    }
  }
  const commandGuide = run(join(headless, "node_modules/.bin/docs"), ["guide"], headless)
  assert.match(commandGuide, /^# Docs SDK agent guide \(@docs-sdk-dev\/cli /)
  assert.match(commandGuide, /docs context/)
  // Without the Web adapter, building says what to install instead of failing on a missing module.
  await mkdir(join(headless, "content"), { recursive: true })
  await writeFile(
    join(headless, "docs.config.ts"),
    'export default { pages: [{ scope: "guide", id: "start", title: "Start", file: "content/start.md" }] }\n',
  )
  await writeFile(join(headless, "content/start.md"), "Start here.\n")
  const unbuildable = spawnSync(join(headless, "node_modules/.bin/docs"), ["build"], {
    cwd: headless,
    encoding: "utf8",
  })
  assert.equal(unbuildable.status, 1, unbuildable.stdout)
  assert.deepEqual(
    JSON.parse(unbuildable.stderr).diagnostics.map((item: { code: string; message: string }) => [
      item.code,
      item.message,
    ]),
    [["DOCS_WEB_ADAPTER_MISSING", "Install @docs-sdk-dev/site to build or validate Web output."]],
  )
  const contracts = docs(headless, "operations") as {
    id: string
    effect: string
    reads: string[]
  }[]
  assert.ok(
    contracts.some((operation) => operation.id === "docs.read" && operation.effect === "read"),
  )
  assert.deepEqual(contracts.find((operation) => operation.id === "docs.read")?.reads, ["output"])
  assert.deepEqual(contracts.find((operation) => operation.id === "docs.eval")?.reads, [
    "sources",
    "output",
    "host-state",
  ])
  const response = docs<{ status: string; effect: string; result: { markdown: string } }>(
    headless,
    "op",
    "docs.read",
    JSON.stringify({ identity: { scope: "guide", id: "deploy" } }),
    "--allow",
    "read",
  )
  assert.deepEqual([response.status, response.effect], ["ok", "read"])
  assert.match(response.result.markdown, /Serve the generated static files/)
  const session =
    [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "pack", version: "0" },
        },
      },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "docs_read", arguments: { identity: { scope: "guide", id: "deploy" } } },
      },
      { jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: pinnedUri } },
    ]
      .map((message) => JSON.stringify(message))
      .join("\n") + "\n"
  const served = spawnSync(join(headless, "node_modules/.bin/docs"), ["mcp", "--advanced"], {
    cwd: headless,
    input: session,
    encoding: "utf8",
  })
  assert.equal(served.status, 0, served.stderr)
  const replies = served.stdout
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as { id: number; result: McpResult })
  assert.deepEqual(
    replies.map((reply) => reply.id).sort(),
    [1, 2, 3, 4],
    "one reply per request, none for the notification",
  )
  const byId = new Map(replies.map((reply) => [reply.id, reply.result] as const))
  assert.equal(byId.get(1)!.protocolVersion, "2025-06-18")
  assert.ok(byId.get(2)!.tools.every((tool) => tool.annotations.readOnlyHint))
  assert.match(
    (JSON.parse(byId.get(3)!.content[0].text) as ReadResult).markdown,
    /Serve the generated static files/,
  )
  assert.deepEqual(byId.get(4)!.contents, [
    { uri: pinnedUri, mimeType: "text/markdown", text: publishedMarkdown },
  ])
  const semanticOnly = join(headless, "semantic-author")
  await mkdir(join(semanticOnly, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(semanticOnly, "package.json"),
    '{"name":"semantic-author","version":"1.0.0","type":"module"}',
  )
  await writeFile(
    join(semanticOnly, "docs.config.ts"),
    'export default { module: { exports: { setup: { scope: "guide", id: "installation" } } } }',
  )
  const semanticFile = join(semanticOnly, "content/pages/guide/installation.ts")
  await writeFile(
    semanticFile,
    `
    import { content } from "@docs-sdk-dev/core/content"
    export default content.group([content.heading("Configure the service"), content.paragraph("Headless TypeScript publication.")])
  `,
  )
  const moduleRelease = JSON.parse(
    run(join(headless, "node_modules/.bin/docs"), ["module", "publish"], semanticOnly),
  ) as { inventoryRevision: string; directory: string }
  await writeFile(semanticFile, 'throw new Error("A Reader must not execute this file")')
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { createHash } from "node:crypto"
    import { readFile } from "node:fs/promises"
    import { join } from "node:path"
    import { openPinnedReader } from "@docs-sdk-dev/reader"
    const reader = await openPinnedReader(${JSON.stringify(moduleRelease.inventoryRevision)}, {
      readBytes: path => readFile(join(${JSON.stringify(moduleRelease.directory)}, path)),
      sha256: bytes => createHash("sha256").update(bytes).digest("hex"),
    })
    assert.match((await reader.reader.read({ scope: "guide", id: "installation" })).markdown, /Headless TypeScript publication/)
    for (const name of ["solid-js", "react", "next", "vite"])
      assert.throws(() => import.meta.resolve(name), {code: "ERR_MODULE_NOT_FOUND"})
  `,
    ],
    semanticOnly,
  )
  // create-docs-sdk, as a user runs it once the packages are published: its own binary makes a project, which then
  // installs the packed Docs SDK packages and builds.
  const creating = join(scratch, "creating")
  const started = performance.now()
  await createProject(creating)
  run("npm", ["install", "--no-audit", "--no-fund", creatorArchive], creating)
  const created = join(scratch, "created-docs")
  assert.match(
    run(join(creating, "node_modules/.bin/create-docs-sdk"), [created], scratch),
    /npm run dev/,
  )
  const createdPackage = JSON.parse(await readFile(join(created, "package.json"), "utf8")) as {
    dependencies: Record<string, string>
  }
  assert.deepEqual(Object.keys(createdPackage.dependencies).sort(), [
    "@docs-sdk-dev/cli",
    "@docs-sdk-dev/core",
    "@docs-sdk-dev/site",
    "@docs-sdk-dev/solid",
    "@solidjs/vite-plugin",
    "@solidjs/web",
    "@ui-sdk/solid",
    "solid-js",
  ])
  // Resolve unreleased transitive SDK packages from their tarballs as a registry would.
  await writeFile(
    join(created, "package.json"),
    JSON.stringify({
      ...createdPackage,
      dependencies: Object.fromEntries(
        Object.entries(createdPackage.dependencies).map(([name, version]) => [
          name,
          name.startsWith("@docs-sdk-dev/") ? "file:" + tarballs.get(name.split("/")[1]!) : version,
        ]),
      ),
      overrides: {
        "create-docs-sdk": "file:" + creatorArchive,
        ...Object.fromEntries(
          [...tarballs]
            .filter(
              ([name]) => !Object.hasOwn(createdPackage.dependencies, "@docs-sdk-dev/" + name),
            )
            .map(([name, path]) => ["@docs-sdk-dev/" + name, "file:" + path]),
        ),
      },
    }),
  )
  run("npm", ["install", "--no-audit", "--no-fund"], created)
  const installedMs = Math.round(performance.now() - started)
  async function serveScaffold(args: string[], check: (origin: URL) => Promise<void>) {
    const dev = spawn(join(created, "node_modules/.bin/docs"), [...args, "--port", "0"], {
      cwd: created,
      stdio: ["ignore", "ignore", "pipe"],
    })
    const closed = once(dev, "close")
    const timer = setTimeout(() => dev.kill(), 90_000)
    const log: string[] = []
    try {
      for await (const line of createInterface({ input: dev.stderr })) {
        log.push(line)
        const url =
          args[0] === "studio"
            ? /^Docs Studio at (http:\/\/[^ ]+\/)__docs\/studio$/.exec(line)?.[1]
            : /Serving .* at (http:\/\/[^ ]+)\. Watching/.exec(line)?.[1]
        if (url) return await check(new URL(url))
      }
      assert.fail("Installed docs " + args.join(" ") + " did not start.\n" + log.join("\n"))
    } finally {
      clearTimeout(timer)
      dev.kill()
      await closed
    }
  }
  await serveScaffold(["dev", "--workbench"], async (url) => {
    const page = await fetch(new URL("guide/writing/", url))
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.match(html, /<h1>Writing pages<\/h1>/)
    assert.match(html, /data-page-inspection/)
    assert.doesNotMatch(html, /data-page-editing|data-docs-editor-/)
    for (const path of [
      "workbench/editor.css",
      "workbench/editor.js",
      "workbench/studio.js",
      "studio",
    ])
      assert.equal((await fetch(new URL("/__docs/" + path, url))).status, 404)
    console.log(
      JSON.stringify({
        recipe: "scaffold-to-first-page",
        installedMs,
        firstPageMs: Math.round(performance.now() - started),
      }),
    )
  })
  const connected = docs<{
    reading: { status: string; guide: { id: string } }
    installed: Record<string, string>
  }>(created, "connect", "--adapt", "--json")
  assert.equal(connected.reading.guide.id, "solid")
  assert.equal(connected.reading.status, "match")
  assert.equal(connected.installed["@docs-sdk-dev/site"], siteRelease.version)
  const review = docs<{ review: string; documents: number }>(created, "autopilot", "run", "--json")
  assert.ok(review.documents > 0)
  await serveScaffold(["studio"], async (url) => {
    const shell = await fetch(new URL("/__docs/studio", url))
    assert.equal(shell.status, 200)
    assert.equal(shell.redirected, true)
    assert.equal(new URL(shell.url).origin, url.origin)
    const html = await shell.text()
    assert.match(html, /id="docs-dev-toolbar"/)
    assert.match(html, /src="\/__docs\/workbench\/studio.js"/)
    assert.doesNotMatch(html, /id="studio"|data-page-editing|data-docs-editor-/)
    assert.equal((await fetch(new URL("/__docs/workbench/editor.js", url))).status, 404)
    const script = await fetch(new URL("/__docs/workbench/studio.js", url))
    assert.equal(script.status, 200, script.ok ? undefined : await script.text())
    assert.match(script.headers.get("content-type") ?? "", /javascript/)
    const request = (action: string, params = {}, origin = url.origin) =>
      fetch(new URL("/__docs/workbench/studio", url), {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ action, params }),
      })
    assert.equal((await request("history", {}, "https://example.org")).status, 403)
    const settings: unknown = await (await request("settings")).json()
    assert.partialDeepStrictEqual(settings, {
      editor: false,
      permissions: { agent: false, checks: false },
    })
    const stored: unknown = await (await request("show", { review: review.review })).json()
    assert.partialDeepStrictEqual(stored, { review: review.review, documents: review.documents })
    if (process.env.DOCS_FRAMEWORK_BROWSER === "1") {
      // The installed Starter does not have the private editor. Source edits are an
      // explicit DevTools action on the page, with the same review step.
      const { chromium } = await import("@playwright/test")
      const browser = await chromium.launch()
      try {
        const page = await browser.newPage()
        const errors: string[] = []
        page.on("pageerror", (error) => errors.push(error.message))
        await page.goto(new URL("/guide/writing/", url).href)
        const file = join(created, "content/guide/writing.md")
        const original = await readFile(file, "utf8")
        const draft = original + "\nThis is a local test edit.\n"
        const button = (name: string) => page.getByRole("button", { name, exact: true })
        const editor = page.getByRole("textbox", { name: "Page source" })
        await button("Studio").waitFor()
        assert.equal(await editor.count(), 0)
        assert.equal(await page.locator("iframe, #studio, [data-docs-editor-surface]").count(), 0)
        await button("Studio").click()
        await button("View source").click()
        assert.equal(await editor.inputValue(), original)
        await editor.fill(draft)
        await button("Preview sizes").click()
        const preview = page.frameLocator("iframe")
        await preview.locator("#main").getByText("This is a local test edit.").waitFor()
        await button("Show saved page").click()
        await preview
          .locator("#main")
          .getByText("This is a local test edit.")
          .waitFor({ state: "hidden" })
        await button("Done").click()
        assert.equal(await readFile(file, "utf8"), original)
        await editor.focus()
        await page.keyboard.press("Escape")
        assert.equal(await editor.inputValue(), draft)
        await button("Dismiss").click()
        await button("Preview changes").click()
        await page.getByText("Preview ready.").waitFor()
        assert.equal(await readFile(file, "utf8"), original)
        await button("Save reviewed changes").click()
        await page.getByText("Saved content/guide/writing.md").waitFor()
        assert.equal(await readFile(file, "utf8"), draft)
        await button("Close Studio").click()
        await page.locator("#main").getByText("This is a local test edit.").waitFor()
        assert.deepEqual(errors, [])
      } finally {
        await browser.close()
      }
    }
  })
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { createRequire } from "node:module"
    import { buildDevToolbar } from "@docs-sdk-dev/site/workbench-bundle"
    // The normal starter can compile DevTools without installing the inline editor.
    assert.throws(() => createRequire(import.meta.url).resolve("@docs-sdk-dev/editor/browser"), {
      code: "MODULE_NOT_FOUND",
    })
    const toolbar = await buildDevToolbar()
    assert.ok(toolbar.includes("/editor.js"))
    assert.doesNotMatch(toolbar, /Loading local source/)
  `,
    ],
    created,
  )
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    import { createHash } from "node:crypto"
    import { createRequire } from "node:module"
    import { resolve, relative } from "node:path"
    import { extractSdkExports } from "@docs-sdk-dev/typescript"
    // The declaration probe must share the SDK’s compiler API, not the starter’s tsc CLI.
    const ts = createRequire(import.meta.resolve("@docs-sdk-dev/typescript"))("typescript")
    const options = { module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, types: [] }
    const source = ts.resolveModuleName("@docs-sdk-dev/site/config", resolve("consumer.ts"), options, ts.sys,
      undefined, undefined, ts.ModuleKind.ESNext).resolvedModule.resolvedFileName
    const program = ts.createProgram([source], options)
    const [fact] = extractSdkExports(program, { source, scope: "sdk/site-config", exports: ["defineConfig"] }, file => ({
      source: relative(process.cwd(), file.fileName), revision: createHash("sha256").update(file.text).digest("hex"),
    }))
    assert.match(fact.data.declaration, /defineConfig.*DocsConfigFactory/)
    assert.deepEqual([...new Set(fact.provenance.map(item => item.source))].sort(),
      ["node_modules/@docs-sdk-dev/site/dist/config.d.ts"])
  `,
    ],
    created,
  )
  const { valid, documents, snapshotRevision } = docs<{
    valid: boolean
    documents: number
    snapshotRevision: string
  }>(created, "validate")
  assert.equal(valid, true)
  assert.equal(documents, 3)
  assert.match(snapshotRevision, /^[0-9a-f]{64}$/)
  assert.equal(docs<{ status: string }>(created, "check").status, "pass")
  const built = docs<BuildReport>(created, "build", "--expected-snapshot", snapshotRevision)
  assert.equal(built.documents, 3)
  assert.equal(built.snapshotRevision, snapshotRevision)
  const cacheBuild = () => {
    const result = spawnSync(join(created, "node_modules/.bin/docs"), ["build"], {
      cwd: created,
      env: { ...process.env, DOCS_SDK_PROJECTION_CACHE: "on", DOCS_SDK_INDEX_CACHE: "on" },
      encoding: "utf8",
    })
    assert.equal(result.status, 0, result.stderr)
    return JSON.parse(result.stdout) as {
      projectionCache: CacheCounts
      searchTextCache: CacheCounts
      semanticShardCache: CacheCounts
      inventoryRevision: string
    }
  }
  const coldCache = cacheBuild()
  assert.deepEqual(coldCache.projectionCache, { hits: 0, misses: 3 })
  assert.ok(coldCache.searchTextCache.misses > 0)
  assert.ok(coldCache.semanticShardCache.misses > 0)
  const cached = cacheBuild()
  assert.deepEqual(cached.projectionCache, { hits: 3, misses: 0 })
  assert.deepEqual(cached.searchTextCache, { hits: coldCache.searchTextCache.misses, misses: 0 })
  assert.deepEqual(cached.semanticShardCache, {
    hits: coldCache.semanticShardCache.misses,
    misses: 0,
  })
  assert.equal(cached.inventoryRevision, built.inventoryRevision)
  assert.match(
    await readFile(join(created, "dist/site/guide/writing/index.html"), "utf8"),
    /<h1>Writing pages<\/h1>/,
  )
  assert.match(await readFile(join(created, "dist/site/index.html"), "utf8"), /data-layout="mark"/)
  // A static origin receives only the publication, in a sibling with no project, install or SDK server.
  const deployment = join(scratch, "static-deployment")
  await cp(await realpath(join(created, "dist/site")), deployment, { recursive: true })
  const staticServer = createServer(async (request, response) => {
    const { pathname } = new URL(request.url!, "http://localhost")
    const path = join(deployment, pathname, pathname.endsWith("/") ? "index.html" : "")
    const bytes = await readFile(path).catch(() => undefined)
    if (!bytes) {
      response.writeHead(404).end()
      return
    }
    const types: Record<string, string> = {
      ".html": "text/html",
      ".css": "text/css",
      ".js": "text/javascript",
      ".json": "application/json",
      ".md": "text/markdown",
    }
    response
      .writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream" })
      .end(bytes)
  })
  staticServer.listen(0, "127.0.0.1")
  await once(staticServer, "listening")
  try {
    const address = staticServer.address()
    assert.ok(address && typeof address === "object")
    const origin = "http://127.0.0.1:" + address.port
    async function get(path: string) {
      const response = await fetch(new URL(path, origin))
      assert.equal(response.status, 200, path)
      return response
    }
    const html = await (await get("/guide/writing/")).text()
    assert.match(html, /<h1>Writing pages<\/h1>/)
    const assets = [...html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|css))"/g)].map(
      (match) => match[1]!,
    )
    assert.ok(
      assets.some((path) => path.endsWith(".css")) && assets.some((path) => path.endsWith(".js")),
    )
    for (const path of new Set(assets)) {
      const asset = await get(path)
      assert.equal(
        asset.headers.get("Content-Type"),
        path.endsWith(".css") ? "text/css" : "text/javascript",
      )
      assert.ok((await asset.arrayBuffer()).byteLength > 0)
    }
    const { openPinnedReader } = await import("@docs-sdk-dev/reader")
    const deployed = await openPinnedReader(built.inventoryRevision, {
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
      readBytes: async (path) => new Uint8Array(await (await get(path)).arrayBuffer()),
    })
    const writing = await deployed.reader.read({ scope: "guide", id: "writing" })
    assert.match(writing!.markdown, /Writing pages/)
    assert.equal((await fetch(origin + "/docs.config.ts")).status, 404)
    console.log(
      JSON.stringify({
        recipe: "standalone-static-deployment",
        documents: deployed.manifest.documents.length,
        assets: new Set(assets).size,
        revision: built.inventoryRevision,
      }),
    )
  } finally {
    staticServer.closeAllConnections()
    await new Promise<void>((done) => staticServer.close(() => done()))
  }
  const ssr = docs<BuildReport>(created, "build", "--ssr")
  const serverRoot = join(scratch, "ssr-deployment")
  await cp(await realpath(join(created, ssr.directory)), join(serverRoot, "dist/site"), {
    recursive: true,
  })
  await cp(join(created, ssr.serverDirectory), join(serverRoot, ssr.serverDirectory), {
    recursive: true,
  })
  await rm(join(serverRoot, "dist/site/guide/writing/index.html"))
  const serving = spawn(
    join(created, "node_modules/.bin/docs"),
    ["start", "--root", serverRoot, "--host", "127.0.0.1", "--port", "0"],
    { cwd: serverRoot, stdio: ["ignore", "ignore", "pipe"] },
  )
  const stopped = once(serving, "close")
  const startTimeout = setTimeout(() => serving.kill(), 30_000)
  try {
    let ready = false
    for await (const line of createInterface({ input: serving.stderr })) {
      const origin = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if (!origin) continue
      const response = await fetch(origin + "/guide/writing/")
      assert.equal(response.status, 200)
      assert.match(await response.text(), /<h1>Writing pages<\/h1>/)
      ready = true
      break
    }
    assert.ok(
      ready,
      "packed Site serves a relocated SSR deployment without project sources or prerendered page HTML",
    )
    console.log(
      JSON.stringify({ recipe: "standalone-ssr-deployment", revision: ssr.buildRevision }),
    )
  } finally {
    clearTimeout(startTimeout)
    serving.kill()
    await stopped
  }
  const markdownOnly = join(scratch, "markdown-only")
  // Keep this independent fixture Markdown-only; the Solid starter now also contains a TSX home.
  await cp(join(created, "content/guide"), join(markdownOnly, "content/guide"), { recursive: true })
  const canonicalCommand = join(created, "node_modules/.bin/docs")
  const initialized = join(scratch, "initialized-with-docs")
  const fresh = JSON.parse(run(canonicalCommand, ["init", initialized], created)) as {
    files: string[]
  }
  assert.ok(
    fresh.files.includes("content/pages/guide/welcome.md") ||
      fresh.files.some((file: string) => file.endsWith(".md") && file.startsWith("content/")),
  )
  assert.equal(
    JSON.parse(await readFile(join(initialized, "package.json"), "utf8")).scripts.dev,
    "docs dev",
  )
  const siteCommand = join(created, "node_modules/.bin/docs-site")
  const plain = JSON.parse(
    run(siteCommand, ["build", "--root", markdownOnly], created),
  ) as BuildReport
  assert.equal(plain.documents, 2)
  assert.match(
    await readFile(join(markdownOnly, "dist/site/index.html"), "utf8"),
    /Introduction · Documentation/,
  )

  const plugin = docs<{ file: string; review: string }>(created, "add", "page-actions")
  assert.equal(plugin.file, "content/extensions/page-actions.extension.ts")
  docs(created, "add", "page-actions", "--apply", plugin.review)
  docs(created, "build")
  const pluginHtml = await readFile(join(created, "dist/site/guide/writing/index.html"), "utf8")
  assert.match(pluginHtml, /data-docs-page-actions/)
  assert.match(pluginHtml, /Copy page/)
  console.log("Verified a registry-installed Site theme plugin from production tarballs.")

  const exported = docs<{ target: string; publicDirectory: string }>(created, "deploy", "static")
  assert.equal(exported.target, "static")
  assert.deepEqual(docs(created, "deploy", "verify", "static"), exported)
  assert.match(
    await readFile(join(exported.publicDirectory, "guide/writing/index.html"), "utf8"),
    /data-docs-page-actions/,
  )
  console.log("Verified the static export and its inventory from the installed CLI.")

  const upgradeFrom = process.env.DOCS_SDK_UPGRADE_FROM
  if (upgradeFrom) {
    const bootstrap = join(scratch, "upgrade-bootstrap")
    const upgrading = join(scratch, "upgrade-consumer")
    await createProject(bootstrap)
    run("npm", ["install", "--no-audit", "--no-fund", "create-docs-sdk@" + upgradeFrom], bootstrap)
    run(join(bootstrap, "node_modules/.bin/create-docs-sdk"), [upgrading], bootstrap)
    run("npm", ["install", "--no-audit", "--no-fund"], upgrading)
    const manifestFile = join(upgrading, "dist/site/manifest.json")
    run("npm", ["run", "build", "--silent"], upgrading)
    const published = async () =>
      (JSON.parse(await readFile(manifestFile, "utf8")) as Manifest).documents
        .map(({ route, title }) => ({ route, title }))
        .sort((a, b) => a.route.localeCompare(b.route))
    const routes = await published()
    assert.ok(routes.length > 0)

    const packageFile = join(upgrading, "package.json")
    const project = JSON.parse(await readFile(packageFile, "utf8")) as PackageManifest & {
      dependencies: Record<string, string>
    }
    const overrides = Object.fromEntries(
      [...tarballs].map(([name, path]) => ["@docs-sdk-dev/" + name, "file:" + path]),
    )
    overrides["create-docs-sdk"] = "file:" + creatorArchive
    // The published Site starter installed Site alone. Its scripts now delegate to the installed CLI.
    for (const name of new Set([...Object.keys(project.dependencies), "@docs-sdk-dev/cli"])) {
      const replacement = overrides[name]
      if (!replacement) continue
      project.dependencies[name] = replacement
      delete overrides[name]
    }
    await writeFile(
      packageFile,
      JSON.stringify({ ...project, overrides: { ...project.overrides, ...overrides } }, null, 2),
    )
    run("npm", ["install", "--no-audit", "--no-fund"], upgrading)
    assert.equal(JSON.parse(run("npm", ["run", "check", "--silent"], upgrading)).status, "pass")
    run("npm", ["run", "build", "--silent"], upgrading)
    assert.deepEqual(await published(), routes)
    console.log(`Verified upgrade from npm ${upgradeFrom} with ${routes.length} routes preserved.`)
  }

  const authored = join(created, "content/guide")
  await mkdir(join(authored, "_components"))
  await writeFile(
    join(authored, "_components/unused.ts"),
    'throw new Error("An undiscovered helper ran"); export default 1',
  )
  await writeFile(
    join(authored, "structured.doc.json"),
    JSON.stringify({
      kind: "document",
      schemaVersion: 2,
      title: "Structured document",
      blocks: [{ blockId: "example", type: "markdown", value: "Authored in JSON." }],
    }),
  )
  await writeFile(
    join(authored, "supported.mdx"),
    '# Supported MDX\n\n<Callout type="warn">\n\nAuthored in MDX.\n\n</Callout>\n',
  )
  await writeFile(
    join(authored, "semantic.ts"),
    `
    import { content } from "@docs-sdk-dev/core/content"
    export const meta = { title: "Semantic TypeScript" }
    export default content.group([content.heading("Installation"), content.paragraph("Installed semantic authoring.")])
  `,
  )
  await writeFile(
    join(authored, "native.tsx"),
    `
    import { content } from "@docs-sdk-dev/core/content"
    import { Content } from "@docs-sdk-dev/solid"
    export const meta = { title: "Native Site authoring", description: "A packed Solid consumer." }
    export const body = content.group([content.heading("Installation"), content.paragraph("Installed native authoring.")])
    export default function Page() { return <section data-installed-native><Content content={body} /></section> }
  `,
  )
  const universal = docs<BuildReport>(created, "build")
  assert.equal(universal.documents, built.documents + 4)
  const universalPath = join(created, "dist/site")
  const universalHtml = await readFile(join(universalPath, "guide/native/index.html"), "utf8")
  assert.match(universalHtml, /data-installed-native/)
  assert.match(universalHtml, /id="installation"/)
  assert.match(universalHtml, /Installed native authoring/)
  assert.match(universalHtml, /A packed Solid consumer/)
  for (const [id, expected] of [
    ["native", /Installed native authoring/],
    ["semantic", /Installed semantic authoring/],
  ] as const) {
    const document = docs<ReadResult>(created, "read", JSON.stringify({ scope: "guide", id }))
    assert.match(document.markdown, expected)
  }
  run(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `
    import assert from "node:assert/strict"
    for (const name of ["react", "react-dom", "next", "@docs-sdk-dev/react", "@docs-sdk-dev/next"]) {
      assert.throws(() => import.meta.resolve(name), { code: "ERR_MODULE_NOT_FOUND" })
    }
  `,
    ],
    created,
  )
  run("npm", ["run", "typecheck"], created)
  console.log(
    "Built and typechecked all five authoring formats in the installed default Site without React or Next.js.",
  )

  console.log(
    "Packed Core, Blood, TypeScript, OpenAPI, CLI, Solid, Site and create-docs-sdk. Verified installed declarations, a four-document build, a two-document Agent move, an exact MDX edit and pinned MCP attachment, headless reads, semantic queries, framework-free Blood, TypeScript and OpenAPI extraction, the operation contract, the CLI command guide, migrations from the repository Skill, the missing Web adapter error, and a project made by create-docs-sdk that installs, checks and builds.",
  )
} finally {
  await rm(scratch, { recursive: true, force: true })
}
