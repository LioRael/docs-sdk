import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { openGitSource, pinGitSource, restoreGitSource } from "@docs-sdk-dev/node/git-source"
import { composeView, projectContent } from "@docs-sdk-dev/core/content"
import { buildSemanticIndex } from "@docs-sdk-dev/core"
import { createSemanticReader, type Manifest } from "@docs-sdk-dev/reader"
import { digest } from "../packages/node/src/project.ts"
import { gitHelpSource } from "../examples/content/src/git-help.ts"

test("clones restore pinned upstream help and bytes offline after HEAD moves, and cache damage is detectable and repairable", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-git-"))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 4 }))
  const repo = join(root, "repo"),
    cache = join(root, "cache"),
    other = join(root, "other")
  await mkdir(join(repo, "manual"), { recursive: true })
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        repo,
        "-c",
        "user.name=Docs",
        "-c",
        "user.email=docs@example.test",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { stdio: "pipe" },
    )
  git("init", "-q")
  await writeFile(join(repo, "manual/help.md"), "Bring a ticket.")
  await writeFile(join(repo, "manual/logo.bin"), Uint8Array.of(255, 1, 0))
  git("add", ".")
  git("commit", "-qm", "first")
  const { execute } = await import("../packages/cli/src/operations.ts")
  const project = join(root, "project")
  await mkdir(project)
  await writeFile(
    join(project, "docs.sources.json"),
    JSON.stringify({
      schemaVersion: 1,
      sources: { museum: { repository: "../repo", ref: "HEAD", directory: "manual" } },
    }),
  )
  const op = (operation: string) =>
    execute(project, { operation, input: { name: "museum" } }, ["write"])
  assert.equal((await op("sources.restore")).diagnostics[0]?.code, "DOCS_GIT_SOURCE")
  assert.equal((await op("sources.sync")).status, "ok")
  const tracked = join(project, "museum.git-lock.json")
  const originalLock = await readFile(tracked, "utf8")
  const lock = await pinGitSource(repo, "museum", "HEAD", "manual")
  await writeFile(join(repo, "manual/help.md"), "New hours.")
  git("commit", "-qam", "second")
  await rm(join(project, ".docs-sdk/git"), { recursive: true })
  assert.equal((await op("sources.restore")).status, "ok")
  assert.equal(await readFile(tracked, "utf8"), originalLock)
  assert.equal(
    (await openGitSource(join(project, ".docs-sdk/git"), JSON.parse(originalLock)).read("help.md"))
      .text,
    "Bring a ticket.",
  )
  const projectCache = join(project, ".docs-sdk/git")
  const help = join(projectCache, lock.files["help.md"]!.sha256)
  const logo = join(projectCache, lock.files["logo.bin"]!.sha256)
  const inode = async (path: string) => (await lstat(path, { bigint: true })).ino
  const before = await Promise.all([inode(help), inode(logo), inode(tracked)])
  assert.equal((await op("sources.restore")).status, "ok")
  assert.deepEqual(await Promise.all([inode(help), inode(logo), inode(tracked)]), before)
  await writeFile(help, "damaged")
  await rm(logo)
  assert.equal((await op("sources.restore")).status, "ok")
  assert.equal(await readFile(help, "utf8"), "Bring a ticket.")
  assert.deepEqual([...(await readFile(logo))], [255, 1, 0])
  assert.equal(await inode(tracked), before[2])
  assert.equal(await readFile(tracked, "utf8"), originalLock)
  await writeFile(join(project, ".docs-sdk/museum.git-source.lock"), "")
  assert.equal((await op("sources.sync")).diagnostics[0]?.code, "DOCS_WRITE_CONFLICT")
  await rm(join(project, ".docs-sdk/museum.git-source.lock"))
  assert.equal((await op("sources.sync")).status, "ok")
  assert.notEqual(await readFile(tracked, "utf8"), originalLock)
  await cp(repo, other, { recursive: true })
  await restoreGitSource(other, cache, lock)
  const fresh = await pinGitSource(other, "museum", "HEAD", "manual")
  assert.notEqual(lock.commit, fresh.commit)
  assert.equal(await readFile(join(other, "manual/help.md"), "utf8"), "New hours.")
  const mount = openGitSource(cache, lock)
  assert.deepEqual([...(await mount.readBytes("logo.bin"))], [255, 1, 0])
  const broken = structuredClone(lock)
  delete broken.files["logo.bin"]
  await assert.rejects(restoreGitSource(other, cache, broken), { code: "DOCS_GIT_SOURCE" })
  await writeFile(join(cache, lock.files["help.md"]!.sha256), "bad")
  await assert.rejects(mount.read("help.md"), { code: "DOCS_GIT_SOURCE" })
  await restoreGitSource(other, cache, lock)
  await rm(other, { recursive: true })
  const text = JSON.stringify(lock)
  const { createSourceSession } = await import("@docs-sdk-dev/node/sources")
  const result = await createSourceSession(
    async () => ({ text, revision: digest(text) }),
    ["content/museum.lock.json"],
    undefined,
    [],
    true,
  ).publish([{ id: "help", from: gitHelpSource(cache, "content/museum.lock.json", "help.md") }])
  assert.equal(result.receipts[0]?.reads[0]?.path, "content/museum.lock.json")
  assert.equal(result.facts[0]?.provenance[0]?.git?.commit, lock.commit)
  const { index } = buildSemanticIndex([], { digest, entities: result.facts })
  const view = composeView(
    { id: "help", document: "fragment:upstream-help", context: {} },
    createSemanticReader(index),
  )
  assert.match(projectContent(view.content).markdown, /Bring a ticket/)
  assert.equal(view.dependencies[0]?.provenance[0]?.git?.ownership, "upstream")
  await symlink("help.md", join(repo, "manual/shortcut"))
  git("add", ".")
  git("commit", "-qm", "link")
  await assert.rejects(pinGitSource(repo, "museum", "HEAD", "manual"), { code: "DOCS_GIT_SOURCE" })
})

test("the Site builds mounted Markdown offline with edition routes, relative links, upstream evidence and collision checks", async (t) => {
  const { execute, buildSite } = await import("../packages/cli/src/operations.ts")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/git-mount-"))
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 4 }))
  const project = join(root, "project"),
    repo = join(root, "upstream")
  await mkdir(join(project, "content"), { recursive: true })
  await mkdir(join(repo, "manual/figures"), { recursive: true })
  await writeFile(join(project, "package.json"), '{"type":"module"}')
  await writeFile(
    join(project, "docs.config.ts"),
    'export const collections = () => ({})\nexport const site = { url: "https://example.test/kb", editUrl: "https://example.test/edit/{path}", theme: { navigationPreset: "sidebar" } }\nexport default { collections: Object.values(collections()), site }\n',
  )
  const asset = "figures/Visitor Map.svg"
  const config = {
    schemaVersion: 1,
    sources: {
      upstream: {
        repository: "../upstream",
        ref: "HEAD",
        directory: "manual",
        mount: { scope: "handbook", dimensions: { locale: "en" }, assets: [asset] },
      },
    },
  }
  const sourceConfig = join(project, "docs.sources.json")
  await writeFile(sourceConfig, JSON.stringify(config))
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path id="map" d="M0 0L10 10"/></svg>'
  await writeFile(join(repo, "manual", asset), svg)
  await writeFile(join(repo, "manual/figures/working-notes.txt"), "Unpublished asset.")
  await writeFile(
    join(repo, "manual/intro.md"),
    "# Welcome\n\n[Hours](./hours.md)\n\n![Visitor map](./figures/Visitor%20Map.svg?v=1#map)\n\n[Download](./figures/Visitor%20Map.svg)",
  )
  await writeFile(join(repo, "manual/hours.md"), "# Hours\n\nWeekdays.")
  await writeFile(
    join(repo, "manual/notice.mdx"),
    '# Notice\n\n<Callout type="info">\n\nCall ahead.\n\n</Callout>\n',
  )
  await writeFile(
    join(repo, "manual/_meta.json"),
    JSON.stringify({ title: "Visitor handbook", pages: ["intro", "hours"] }),
  )
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        repo,
        "-c",
        "user.name=Docs",
        "-c",
        "user.email=docs@example.test",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { stdio: "pipe" },
    )
  git("init", "-q")
  git("add", ".")
  git("commit", "-qm", "manual")
  const synced = await execute(
    project,
    { operation: "sources.sync", input: { name: "upstream" } },
    ["write"],
  )
  assert.equal(synced.status, "ok")
  const commit = git("rev-parse", "HEAD").toString().trim()
  await rename(repo, join(root, "offline"))
  const { inventoryRevision } = await buildSite(project)
  const out = join(project, "dist/site")
  const manifest = JSON.parse(await readFile(join(out, "manifest.json"), "utf8")) as Manifest
  const intro = manifest.documents.find((item: { title: string }) => item.title === "Welcome")!
  assert.equal(intro.route, "/handbook/locale/en/intro/")
  assert.deepEqual(intro.provenance[0].git, {
    source: "upstream",
    commit,
    path: "manual/intro.md",
    ownership: "upstream",
  })
  const html = await readFile(join(out, intro.route, "index.html"), "utf8")
  assert.match(html, /href="\/kb\/handbook\/locale\/en\/hours\/"/)
  assert.match(html, /src="\/kb\/source-assets\/upstream\/figures\/Visitor%20Map.svg\?v=1#map"/)
  assert.match(html, /href="\/kb\/source-assets\/upstream\/figures\/Visitor%20Map.svg"/)
  const { openPinnedReader } = await import("@docs-sdk-dev/reader")
  const publication = await openPinnedReader(inventoryRevision, {
    sha256: digest,
    readBytes: (path) => readFile(join(out, path)),
  })
  assert.equal(await publication.readText("source-assets/upstream/" + asset), svg)
  assert.match(
    (await publication.reader.read(intro.identity))!.markdown,
    /\/source-assets\/upstream\/figures\/Visitor%20Map.svg\?v=1#map/,
  )
  await assert.rejects(readFile(join(out, "source-assets/upstream/figures/working-notes.txt")), {
    code: "ENOENT",
  })
  const metadataFolder = join(project, "content/pages/handbook/@locale=en")
  await mkdir(metadataFolder, { recursive: true })
  await writeFile(
    join(metadataFolder, "meta.json"),
    JSON.stringify({ title: "Local reading order", pages: ["hours", "...", "intro"] }),
  )
  await buildSite(project)
  const localPage = await readFile(join(out, intro.route, "index.html"), "utf8")
  assert.match(localPage, /Local reading order/)
  const locallyOrdered = JSON.parse(await readFile(join(out, "manifest.json"), "utf8")) as Manifest
  assert.deepEqual(
    locallyOrdered.documents.find((item: { title: string }) => item.title === "Welcome")!
      .provenance[0].git,
    intro.provenance[0].git,
  )
  await rm(join(metadataFolder, "meta.json"))
  assert.equal((await buildSite(project)).inventoryRevision, inventoryRevision)
  config.sources.upstream.mount.assets = []
  await writeFile(sourceConfig, JSON.stringify(config))
  await assert.rejects(buildSite(project), { code: "DOCS_REFERENCE_UNKNOWN" })
  config.sources.upstream.mount.assets = [asset]
  await writeFile(sourceConfig, JSON.stringify(config))
  const parentCollision = join(project, "public/source-assets/upstream")
  await mkdir(join(project, "public/source-assets"), { recursive: true })
  await writeFile(parentCollision, "Local file")
  await assert.rejects(buildSite(project), { code: "DOCS_PUBLIC_CONFLICT" })
  await rm(parentCollision)
  assert.doesNotMatch(html, /example\.test\/edit\//)
  const file = "content/pages/handbook/@locale=en/notice.mdx"
  const { previewMdx } = await import("../packages/cli/src/mdx-preview.ts")
  const inspected = await previewMdx(project, { file })
  const edit = {
    type: "mdx.attribute" as const,
    component: "Callout",
    offset: inspected.elements[0]!.offset,
    name: "type",
    expected: "info",
    value: "warn",
  }
  const input = { file, edit, expectedRevision: inspected.revision }
  const preview = await previewMdx(project, input)
  assert.equal(preview.ownership, "upstream")
  const rejected = await execute(
    project,
    {
      operation: "content.mdx.apply",
      input: {
        ...input,
        candidateRevision: preview.candidateRevision,
      },
    },
    ["write"],
    false,
  )
  assert.equal(rejected.diagnostics[0]?.code, "DOCS_EDIT_INVALID")
  assert.equal((await previewMdx(project, { file })).revision, inspected.revision)
  const offline = join(root, "offline")
  await rename(offline, repo)
  await writeFile(join(repo, "manual", asset), svg.replace("M0 0L10 10", "M0 0L5 5"))
  await writeFile(
    join(repo, "manual/hours.md"),
    "# Hours\n\n[Staff notes](./figures/working-notes.txt)",
  )
  git("commit", "-qam", "refresh map and add staff notes")
  config.sources.upstream.mount.assets.push("figures/working-notes.txt")
  await writeFile(sourceConfig, JSON.stringify(config))
  assert.equal(
    (await execute(project, { operation: "sources.sync", input: { name: "upstream" } }, ["write"]))
      .status,
    "ok",
  )
  await rename(repo, offline)
  const { impact, impactMarkdown } = await import("../packages/cli/src/impact.ts")
  const expected = [
    {
      path: "public/source-assets/upstream/" + asset,
      change: "modified",
      documents: [{ route: intro.route, sections: ["body"] }],
    },
  ]
  const files = await impact(project, { mode: "files" })
  assert.deepEqual("assetDependants" in files && files.assetDependants, expected)
  const report = await impact(project, { against: out, baselinePin: inventoryRevision })
  assert.equal(report.mode, "semantic")
  assert.deepEqual("assetDependants" in report && report.assetDependants, [
    ...expected,
    {
      path: "public/source-assets/upstream/figures/working-notes.txt",
      change: "added",
      documents: [{ route: "/handbook/locale/en/hours/", sections: ["body"] }],
    },
  ])
  assert.match(impactMarkdown(report), /Pages that link to changed public assets:/)
  const target = join(project, "content/pages/handbook/@locale=en")
  await mkdir(target, { recursive: true })
  await writeFile(join(target, "intro.md"), "# My page")
  await assert.rejects(buildSite(project), { code: "DOCS_GIT_SOURCE" })
})

test("smart HTTP synchronizes a named ref and restores its old commit after the branch advances", async (t) => {
  const { createServer } = await import("node:http")
  const { updateGitSource } = await import("../packages/node/src/source-operations.ts")
  const root = await mkdtemp(join(tmpdir(), "docs-sdk-remote-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const repo = join(root, "remote.git"),
    project = join(root, "project")
  await mkdir(repo)
  await mkdir(project)
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        repo,
        "-c",
        "user.name=Docs",
        "-c",
        "user.email=docs@example.test",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { stdio: "pipe" },
    )
  git("init", "-qb", "main")
  await writeFile(join(repo, "help.md"), "Original")
  git("add", ".")
  git("commit", "-qm", "initial")
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url!, "http://localhost")
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk)
      const body = Buffer.concat(chunks)
      const output = execFileSync("git", ["http-backend"], {
        input: body,
        env: {
          ...process.env,
          GIT_HTTP_EXPORT_ALL: "1",
          GIT_PROJECT_ROOT: root,
          PATH_INFO: url.pathname,
          QUERY_STRING: url.search.slice(1),
          REQUEST_METHOD: req.method,
          CONTENT_TYPE: req.headers["content-type"] ?? "",
          CONTENT_LENGTH: String(body.length),
        },
      })
      const end = output.indexOf("\r\n\r\n")
      for (const line of output.subarray(0, end).toString().split("\r\n")) {
        const colon = line.indexOf(":")
        const key = line.slice(0, colon),
          value = line.slice(colon + 1).trim()
        if (key === "Status") res.statusCode = parseInt(value)
        else res.setHeader(key, value)
      }
      res.end(output.subarray(end + 4))
    } catch {
      res.writeHead(500).end()
    }
  })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address === "object")
  const repository = `http://127.0.0.1:${address.port}/remote.git/.git`
  const spec = { repository, ref: "refs/heads/main" }
  const config = join(project, "docs.sources.json")
  await writeFile(config, JSON.stringify({ schemaVersion: 1, sources: { museum: spec } }))
  const first = await updateGitSource(project, "museum", "sync")
  const path = join(project, "museum.git-lock.json"),
    lock = await readFile(path, "utf8")
  assert.equal(JSON.parse(lock).remote, repository)
  await writeFile(join(repo, "help.md"), "Updated")
  git("commit", "-qam", "second")
  const cache = join(project, ".docs-sdk/git")
  await rm(cache, { recursive: true })
  assert.equal((await updateGitSource(project, "museum", "restore")).commit, first.commit)
  assert.equal((await openGitSource(cache, JSON.parse(lock)).read("help.md")).text, "Original")
  assert.equal(await readFile(path, "utf8"), lock)
  const advanced = await updateGitSource(project, "museum", "sync")
  assert.notEqual(advanced.commit, first.commit)
  const advancedLock = await readFile(path, "utf8")
  const missing = { ...spec, ref: "refs/heads/missing" }
  await writeFile(config, JSON.stringify({ schemaVersion: 1, sources: { museum: missing } }))
  await assert.rejects(updateGitSource(project, "museum", "sync"), /refs\/heads\/missing/)
  assert.equal(await readFile(path, "utf8"), advancedLock)
  assert.deepEqual(
    (await readdir(join(project, ".docs-sdk"))).filter(
      (name) => name.startsWith("git-fetch-") || name.endsWith(".git-source.lock"),
    ),
    [],
  )
  await writeFile(config, JSON.stringify({ schemaVersion: 1, sources: { museum: spec } }))
  assert.equal((await updateGitSource(project, "museum", "sync")).commit, advanced.commit)
})

test("fresh CLI builds compose selective Git inputs into reference pages, independent models and a binary asset offline", async (t) => {
  const { execFile } = await import("node:child_process")
  const { promisify } = await import("node:util")
  const { execute } = await import("../packages/cli/src/operations.ts")
  const { capture } = await import("../packages/node/src/project.ts")
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(join(process.cwd(), ".docs-sdk/git-provider-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const repo = join(root, "upstream"),
    project = join(root, "first"),
    fresh = join(root, "second")
  await mkdir(repo)
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      [
        "-C",
        repo,
        "-c",
        "user.name=Docs",
        "-c",
        "user.email=docs@example.test",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { stdio: "pipe" },
    )
  git("init", "-q")
  const api = JSON.parse(
    await readFile("examples/content/content/sources/sessions.openapi.json", "utf8"),
  ) as {
    paths: Record<string, Record<string, { responses: Record<string, unknown> }>>
  }
  api.paths["/session"].post.responses["400"] = {
    description: "Invalid request",
    content: {
      "application/json": { schema: { $ref: "./models.json#/components/schemas/Problem" } },
    },
  }
  const spec = Buffer.from(JSON.stringify(api))
  const model = JSON.stringify({
    components: {
      schemas: { Problem: { type: "object", properties: { detail: { type: "string" } } } },
    },
  })
  const catalog = JSON.stringify({
    openapi: "3.1.0",
    info: { title: "Shared models", version: "1" },
    components: { schemas: { Problem: { $ref: "./models.json#/components/schemas/Problem" } } },
  })
  const unused = '{"owner":"upstream"}'
  await writeFile(join(repo, "api.json"), spec)
  await writeFile(join(repo, "models.json"), model)
  await writeFile(join(repo, "catalog.json"), catalog)
  await writeFile(join(repo, "internal.json"), unused)
  await writeFile(join(repo, "help.md"), "# Upstream help")
  await writeFile(join(repo, "logo.bin"), Uint8Array.of(255, 0, 5))
  git("add", ".")
  git("commit", "-qm", "first")
  const commit = git("rev-parse", "HEAD").toString().trim()
  await mkdir(join(project, "content/pages/guide"), { recursive: true })
  await writeFile(
    join(project, "content/pages/guide/intro.md"),
    "# Sessions\n\nCall POST /session to sign in.",
  )
  await writeFile(join(project, "package.json"), '{"type":"module"}')
  const settings = {
    schemaVersion: 1,
    sources: {
      sessions: {
        repository: "../upstream",
        ref: "HEAD",
        providerInputs: ["api.json", "models.json", "logo.bin"],
        mount: { scope: "handbook" },
      },
      archive: {
        repository: "../upstream",
        ref: "HEAD",
        providerInputs: ["catalog.json", "models.json"],
      },
    },
  }
  const config = join(project, "docs.sources.json")
  await writeFile(config, JSON.stringify(settings))
  await cp("examples/content/src/git-api.ts", join(project, "content/git-api.ts"))
  await writeFile(
    join(project, "docs.config.ts"),
    `import { defineSource } from "@docs-sdk-dev/core/sources"
import { defineConfig } from "@docs-sdk-dev/node/config"
    import { pinnedGitApi } from "./content/git-api.ts"
    const sessions = pinnedGitApi({ source: "sessions", scope: "sessions", entry: "api.json", dependencies: ["models.json"] })
    const archive = pinnedGitApi({ source: "archive", scope: "archive", entry: "catalog.json", dependencies: ["models.json"] })
    const spec = "content/sources/sessions/api.json", logo = "content/sources/sessions/logo.bin"
    const assets = defineSource({ sourceId: "assets", implementationRevision: "1", inputs: [spec, logo], cache: { version: "1", inputs: "context" }, async load({ read }) {
      return { facts: [],
        relations: [{ source: "section:guide/intro#body", target: "api:sessions/signIn", type: "derivedFrom",
          provenance: [{ source: spec, revision: (await read(spec)).revision, git: (await read(spec)).git }] }],
        assets: [{ path: "logo.bin", bytes: (await read(logo)).bytes() }] }
    } })
    export default defineConfig({ sources: [sessions.source, archive.source, assets],
      collections: [sessions.reference()] })`,
  )
  const request = { input: { name: "sessions" }, operation: "sources.sync" }
  assert.equal((await execute(project, request)).status, "ok")
  assert.equal((await execute(project, { ...request, input: { name: "archive" } })).status, "ok")
  const paths = (await capture(project)).files
  assert.equal(paths.has("content/sources/sessions/help.md"), false)
  assert.equal(paths.has("content/sources/archive/logo.bin"), false)
  assert.equal(paths.has("content/pages/handbook/help.md"), true)
  await writeFile(
    config,
    JSON.stringify({
      ...settings,
      sources: {
        ...settings.sources,
        sessions: { ...settings.sources.sessions, providerInputs: true },
      },
    }),
  )
  assert.equal(
    (await capture(project)).files.get("content/sources/sessions/internal.json")?.text,
    unused,
  )
  await writeFile(config, JSON.stringify(settings))
  await cp(project, fresh, {
    recursive: true,
    filter: (path) => path !== join(project, ".docs-sdk"),
  })
  await writeFile(join(repo, "api.json"), spec.toString().replace("signIn", "otherOperation"))
  git("commit", "-qam", "updated")
  assert.equal((await execute(fresh, { ...request, operation: "sources.restore" })).status, "ok")
  assert.equal(
    (await execute(fresh, { operation: "sources.restore", input: { name: "archive" } })).status,
    "ok",
  )
  await rename(repo, join(root, "offline"))
  for (const dir of [fresh, project]) await rm(join(dir, ".docs-sdk/git", digest(unused)))
  async function build(dir: string) {
    const { stdout } = await promisify(execFile)(process.execPath, [
      join(process.cwd(), "packages/cli/dist/cli.js"),
      "build",
      "--root",
      dir,
    ])
    const report = JSON.parse(stdout) as { buildRevision: string; inventoryRevision: string }
    const site = join(dir, "dist/site")
    const manifest = JSON.parse(await readFile(join(site, "manifest.json"), "utf8")) as Manifest
    const receipt = manifest.sources!.find(
      (item: { adapter: string }) => item.adapter === "sessions",
    )!
    assert.deepEqual(receipt.declaration, {
      outputs: ["facts", "relations"],
      entityTypes: ["api", "schema", "field"],
    })
    assert.deepEqual(receipt.reads[0], {
      path: "content/sources/sessions/api.json",
      revision: digest(spec),
      git: { source: "sessions", commit, path: "api.json", ownership: "upstream" },
    })
    assert.deepEqual(receipt.reads[1], {
      path: "content/sources/sessions/models.json",
      revision: digest(model),
      git: { source: "sessions", commit, path: "models.json", ownership: "upstream" },
    })
    assert.deepEqual([...(await readFile(join(site, "logo.bin")))], [255, 0, 5])
    assert.match(
      await readFile(join(site, "sessions/sign-in/index.html"), "utf8"),
      /Invalid request/,
    )
    assert.match(await readFile(join(site, "handbook/help/index.html"), "utf8"), /Upstream help/)
    assert.equal(
      manifest.documents.some(
        (document: { identity: { scope: string } }) => document.identity.scope === "archive",
      ),
      false,
    )
    const entity = await execute(dir, {
      operation: "semantic.entity",
      input: { id: "schema:archive/Problem" },
    })
    assert.equal(entity.status, "ok")
    assert.match(JSON.stringify(entity.result), /content\/sources\/archive\/models\.json/)
    assert.ok(JSON.stringify(entity.result).includes(commit))
    return [manifest.snapshot!.revision, report.buildRevision, report.inventoryRevision]
  }
  assert.deepEqual(await build(fresh), await build(project))
  await mkdir(join(fresh, "content/sources/sessions"), { recursive: true })
  await writeFile(join(fresh, "content/sources/sessions/api.json"), "local")
  await assert.rejects(capture(fresh), {
    code: "DOCS_GIT_SOURCE",
    location: { source: "content/sources/sessions/api.json" },
  })
  for (const [providerInputs, source] of [
    [["api.json", "api.json"], "sessions"],
    [["missing.json"], "missing.json"],
  ] as const) {
    await writeFile(
      config,
      JSON.stringify({
        ...settings,
        sources: {
          ...settings.sources,
          sessions: { ...settings.sources.sessions, providerInputs },
        },
      }),
    )
    await assert.rejects(capture(project), { code: "DOCS_GIT_SOURCE", location: { source } })
  }
})
