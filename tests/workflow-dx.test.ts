import { previewWorkbench } from "../packages/node/src/workbench.ts"
import { digest } from "@docs-sdk-dev/node/internal/project"
import { defineSource } from "@docs-sdk-dev/core/sources"
import test from "node:test"
import assert from "node:assert/strict"
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { execFileSync } from "node:child_process"
import { parseCommand } from "../packages/cli/src/commands.ts"
import { execute } from "../packages/cli/src/operations.ts"
import { explainProject, fixProject, newDocument } from "../packages/cli/src/workflow.ts"
import { sourceSession } from "../packages/node/src/source-session.ts"
import { env, type SourceContext, type SourceInstance } from "@docs-sdk-dev/core/sources"
import { DocsError } from "@docs-sdk-dev/core"

async function fixture(t: { after(cleanup: () => Promise<void>): void }) {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/workflow-test-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  return {
    root,
    async put(file: string, text: string) {
      const target = join(root, file)
      await mkdir(dirname(target), { recursive: true })
      await writeFile(target, text)
    },
  }
}

test("Workbench captures candidate bytes for Sources that depend on edited content", async (t) => {
  const { root, put } = await fixture(t)
  const file = "content/pages/guide/start.md"
  const before = "# Start\n\nOriginal instructions."
  await put(file, before)
  await put("content/pages/guide/summary.md", "# Summary")
  await put(
    "content/pages/guide/summary.source.ts",
    `
    import { inlineSource } from "@docs-sdk-dev/core/sources"
    export default inlineSource(async ({ read }) => {
      const { text } = await read("${file}")
      const markdown = text.includes("Revised instructions") ? "Revised summary" : "Original summary"
      return [{ id: "summary", title: "Summary", replace: { markdown } }]
    })
  `,
  )
  const draft = {
    file,
    expected: digest(before),
    candidate: "# Start\n\nRevised instructions.",
  }
  const aborted = new AbortController()
  aborted.abort()
  await assert.rejects(previewWorkbench(root, draft, aborted.signal), { name: "AbortError" })
  const format = await previewWorkbench(root, draft)
  assert.match(
    format.pages.find(({ route }) => route === "/guide/summary/")?.markdown ?? "",
    /Revised summary/,
  )
  assert.equal(await readFile(join(root, file), "utf8"), before)
})

test("new previews flat content and applies only a current, permitted review", async (t) => {
  const { root, put } = await fixture(t)
  await put("content/guide/index.md", "# Guide\n")
  const request = parseCommand("new", ["guide/install"])!
  assert.equal(request.operation, "content.new.preview")
  const response = await execute(root, request, ["read"])
  assert.equal(response.status, "ok")
  if (response.status !== "ok") return
  const first = response.result as { file: string; route: string; review: string }
  assert.equal(first.file, "content/guide/install.md")
  assert.equal(first.route, "/guide/install/")
  await assert.rejects(readFile(join(root, first.file)), { code: "ENOENT" })
  const apply = parseCommand("new", ["guide/install", "--apply", first.review])!
  const denied = await execute(root, apply, ["read"])
  assert.notEqual(denied.status, "ok")
  await put("content/guide/index.md", "# Updated\n")
  await assert.rejects(newDocument(root, { path: "guide/install", review: first.review }), {
    code: "DOCS_PLAN_STALE",
  })
  const second = await newDocument(root, { path: "guide/install" })
  await newDocument(root, { path: "guide/install", review: second.review })
  const createdReceipt = await readFile(
    join(root, ".docs-sdk/refactors", second.review + ".json"),
    "utf8",
  )
  assert.match(createdReceipt, /"state":"applied"/)
  assert.equal(await readFile(join(root, first.file), "utf8"), "# Install\n")
  await put("content/guide/index.md", "# Another change\n")
  const replay = await execute(
    root,
    { operation: "content.new.apply", input: { path: "guide/install", review: second.review } },
    ["write"],
  )
  assert.equal(replay.status, "ok")
  assert.equal(Reflect.get(replay.result as object, "status"), "already_current")
  assert.equal(await readFile(join(root, first.file), "utf8"), "# Install\n")
  const json = await newDocument(root, { path: "guide/json", format: "json" })
  assert.equal(json.file, "content/guide/json.doc.json")
  const explained = await explainProject(root, { target: "/guide/install" })
  assert.equal(explained.status, "exact")
  assert.ok("discovery" in explained && "navigation" in explained)
  assert.equal(explained.discovery, "content-directory")
  assert.equal(explained.navigation?.directory, "included")
  const text = execFileSync(
    process.execPath,
    [resolve("packages/cli/dist/cli.js"), "explain", "/guide/install", "--format", "text"],
    { cwd: root, encoding: "utf8" },
  )
  assert.match(text, /Discovered through content-directory/)
})

test("explain uses effective navigation and the public access view", async (t) => {
  const { root, put } = await fixture(t)
  await put(
    "content/guide/_meta.json",
    '{"defaults":{"navigation":{"hidden":true},"layout":"full"}}',
  )
  await put("content/guide/visible.md", "# Discoverable by route\n\n## Recovery")
  await put("content/private/_meta.json", '{"defaults":{"access":"member"}}')
  await put("content/private/record.md", "# Confidential runbook")
  await put("content/guide/registered.md", "A programmatically registered document.\n")
  await put(
    "docs.config.ts",
    `
    import { defineAccess } from "@docs-sdk-dev/core"
    export default {
      access: defineAccess({ context: () => ({}), policies: { member: () => false } }),
      pages: [{ file: "content/guide/registered.md", scope: "guide", id: "registered", title: "Registered" }],
    }
  `,
  )
  const hidden = await explainProject(root, { target: "/guide/visible/" })
  assert.ok("navigation" in hidden && "defaults" in hidden)
  assert.equal(hidden.navigation?.reason, "hidden-by-effective-metadata")
  assert.equal(hidden.layout, "full")
  const registered = await explainProject(root, { target: "/guide/registered/" })
  assert.ok("discovery" in registered)
  assert.equal(registered.discovery, "declared-source")
  assert.ok(
    hidden.defaults?.some(
      ({ field, source }) => field === "navigation" && source === "content/guide/_meta.json",
    ),
  )
  const anchored = await explainProject(root, {
    target: "/guide/visible?ctx.mode=brief#%72ecovery",
  })
  assert.ok("anchor" in anchored)
  assert.deepEqual(anchored.anchor, { id: "recovery", exists: true })
  const broken = await explainProject(root, { target: "/guide/visible/#missing" })
  assert.ok("anchor" in broken)
  assert.deepEqual(broken.anchor, { id: "missing", exists: false })
  const denied = await explainProject(root, { target: "/private/record/#record" })
  assert.equal(denied.status, "not-found")
  assert.doesNotMatch(JSON.stringify(denied), /Confidential|content\/private/)
})

test("explain evaluates a deployed URL with the same reading projection as the page", async (t) => {
  const { root, put } = await fixture(t)
  await put(
    "docs.config.ts",
    `export default {
      site: { url: "https://docs.example/manual/" },
      dimensions: { detail: { values: ["brief", "deep"], default: "brief", kind: "preference" } }
    }`,
  )
  await put(
    "content/guide/setup.mdx",
    `# Set up

<When detail="deep">

## Diagnostics

Read the power meter.

</When>
`,
  )
  const setup = "https://docs.example/manual/guide/setup/"
  const brief = await explainProject(root, { target: setup + "#diagnostics" })
  assert.ok("anchor" in brief && "context" in brief)
  assert.deepEqual(brief.anchor, { id: "diagnostics", exists: false })
  assert.deepEqual(brief.context?.effective, { detail: "brief" })
  const deep = await explainProject(root, { target: setup + "?ctx.detail=deep#diagnostics" })
  assert.ok("anchor" in deep && "context" in deep)
  assert.deepEqual(deep.anchor, { id: "diagnostics", exists: true })
  assert.deepEqual(deep.context?.requested, { detail: "deep" })
  assert.deepEqual(deep.context?.effective, { detail: "deep" })
  const response = await execute(
    root,
    { operation: "docs.explain", input: { target: setup + "?ctx.detail=deep#diagnostics" } },
    ["read"],
  )
  assert.equal(response.status, "ok", JSON.stringify(response))
})

test("explain distinguishes explicit activation and inherited extension dependencies", async (t) => {
  const { root, put } = await fixture(t)
  await put(
    "content/extensions/handbook.extension.ts",
    `
    import { defineExtension } from "@docs-sdk-dev/core/extensions"
    const base = defineExtension({ id: "manual/base", version: "1.0.0" })
    export default defineExtension({ id: "manual/handbook", version: "1.0.0", extends: [base] })
  `,
  )
  const parent = await explainProject(root, { target: "extension:manual/handbook" })
  const child = await explainProject(root, { target: "extension:manual/base" })
  assert.equal(parent.enabledBy, "activation-file")
  assert.equal(child.enabledBy, "extension-dependency")
  assert.deepEqual("contributedBy" in child && child.contributedBy, ["manual/handbook"])
})
test("fix changes the parsed link destination and leaves prose and code intact", async (t) => {
  const { root, put } = await fixture(t)
  const source = [
    "# Start",
    "",
    "[Current](/old/)",
    "[Details](/old/?locale=en&mode=preview#details)",
    "[Unresolved](/old/#elsewhere)",
    "",
    "`[Example](/old/)`",
    "",
  ].join("\n")
  await put("content/index.md", source)
  await put("content/new.md", "# New\n\n## Details\n\nMore information.\n")
  await put("docs.config.ts", 'export default { redirects: [{ from: "/old/", to: "/new/" }] }')
  const preview = await fixProject(root, {})
  const repairs = "repairs" in preview ? preview.repairs : []
  assert.equal(repairs!.length, 1)
  assert.equal(repairs![0]!.file, "content/index.md")
  assert.deepEqual(repairs![0]!.edits, [
    { from: "/old/", to: "/new/", line: 3 },
    {
      from: "/old/?locale=en&mode=preview#details",
      to: "/new/?locale=en&mode=preview#details",
      line: 4,
    },
  ])
  const applied = await fixProject(root, { review: repairs![0]!.review })
  assert.equal(applied.status, "applied")
  const fixedReceipt = await readFile(
    join(root, ".docs-sdk/refactors", repairs![0]!.review + ".json"),
    "utf8",
  )
  assert.match(fixedReceipt, /"state":"applied"/)
  await put(
    "docs.config.ts",
    'throw new Error("Do not reload project code for a completed receipt")',
  )
  const replay = await fixProject(root, { review: repairs![0]!.review })
  assert.equal(replay.status, "already_current")
  assert.equal(
    await readFile(join(root, "content/index.md"), "utf8"),
    source
      .replace("[Current](/old/)", "[Current](/new/)")
      .replace("[Details](/old/", "[Details](/new/"),
  )
})

test("producer secret references redact credentialed failures and block raw content or asset leaks", async () => {
  const name = "DOCS_SDK_WORKFLOW_SECRET_TEST"
  const secret = "secret-workflow-credential"
  const ref = env(name)
  process.env[name] = secret
  const read = async () => {
    throw Error("This source has no file input")
  }
  const load = (adapter: SourceInstance<unknown>) =>
    sourceSession(read, []).select({ id: "guide", from: adapter })
  try {
    const get = (ctx: SourceContext) => {
      assert.equal(ctx.readSecret?.(ref), secret)
      return [{ id: "redacted", title: "Redacted", data: "public" }]
    }
    assert.equal(
      (await load(defineSource({ load: (context) => ({ records: get(context) }) })))[0]?.data,
      "public",
    )
    for (const adapter of [
      (ctx: SourceContext) => [{ id: "bad", title: "Bad", data: ctx.readSecret?.(ref) }],
      (ctx: SourceContext) => {
        throw Error(ctx.readSecret?.(ref))
      },
    ]) {
      await assert.rejects(
        load(defineSource({ load: (context) => ({ records: adapter(context) }) })),
        (error: unknown) =>
          error instanceof DocsError &&
          error.code === "DOCS_SOURCE_SECRET" &&
          !error.message.includes(secret),
      )
    }
  } finally {
    delete process.env[name]
  }
  await assert.rejects(
    load(
      defineSource({
        load(ctx) {
          ctx.readSecret?.(ref)
          return { records: [] }
        },
      }),
    ),
    {
      code: "DOCS_SOURCE_SECRET_MISSING",
    },
  )
})

test("outline views resolve through the resource registry and scoped defaults", async (t) => {
  const { root, put } = await fixture(t)
  await put(
    "docs.config.ts",
    `export default {
    site: { outline: "full" },
    pages: [{ scope: "guide", id: "declared", title: "Declared", file: "content/guide/declared.md",
      outline: "full", text: "## Configuration" }],
  }`,
  )
  await put("content/guide/declared.md", "# Declared\n\n## Configuration")
  await put(
    "content/outlines/topics.outline.ts",
    'import { defineOutline } from "@docs-sdk-dev/reader"\nexport default defineOutline({ include: ["heading"], depth: [2, 2], sort: "title", groupBy: "section" })',
  )
  await put("content/guide/_meta.json", '{"defaults":{"outline":"topics"}}')
  const body = "# Install\n\n## Zulu\n\n### Details\n\n## Alpha\n"
  await put("content/help/topics.md", "# Topics")
  await put("content/help/topics/details.md", "# Details")
  await put("content/guide/sub/install.md", body)
  await put("content/guide/reset.md", "---\noutline: null\n---\n" + body)
  await put("content/guide/local.md", "---\noutline: compact\n---\n" + body)
  const inherited = await explainProject(root, { target: "/guide/sub/install" })
  assert.ok("outline" in inherited)
  assert.deepEqual(inherited.outline, {
    selection: "scoped",
    view: { include: ["heading"], depth: [2, 2], sort: "title", groupBy: "section" },
    name: "topics",
    source: "content/guide/_meta.json",
    definition: "content/outlines/topics.outline.ts",
    extension: undefined,
  })
  const declared = await explainProject(root, { target: "/guide/declared" })
  assert.ok("outline" in declared)
  assert.equal(declared.outline?.source, "content/guide/declared.md")
  assert.equal(declared.outline?.name, "full")
  const cleared = await explainProject(root, { target: "/guide/reset" })
  assert.ok("outline" in cleared)
  assert.equal(cleared.outline?.view, null)
  const local = await explainProject(root, { target: "/guide/local" })
  assert.ok("outline" in local)
  assert.equal(local.outline?.name, "compact")
  await put("content/guide/_meta.json", '{"defaults":{"outline":"missing"}}')
  await assert.rejects(explainProject(root, { target: "/guide/sub/install" }), {
    code: "DOCS_OUTLINE_UNKNOWN",
  })
})
