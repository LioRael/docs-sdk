import { copyPlayground } from "./fixtures/playground.ts"
import test from "node:test"
import assert from "node:assert/strict"
import { writeFileSync } from "node:fs"
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { serveDev, type DevMessage } from "../packages/cli/src/dev.ts"
import { rollbackPublication } from "../packages/node/src/publications.ts"

/** Collect the dev server's events from its event stream. */
async function listen(url: string) {
  const messages: DevMessage[] = []
  const controller = new AbortController()
  const response = await fetch(new URL("/__docs/events", url), { signal: controller.signal })
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  void (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) return
        buffer += decoder.decode(value, { stream: true })
        for (let end = buffer.indexOf("\n\n"); end !== -1; end = buffer.indexOf("\n\n")) {
          const chunk = buffer.slice(0, end)
          buffer = buffer.slice(end + 2)
          if (chunk.startsWith("data: ")) messages.push(JSON.parse(chunk.slice(6)) as DevMessage)
        }
      }
    } catch {
      /* closed */
    }
  })()
  return { messages, close: () => controller.abort() }
}

test("docs dev serves the site, rebuilds on save, reports a failed build with its line, and reloads helpers", async () => {
  const checkout = process.cwd()
  await mkdir(resolve(checkout, ".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(checkout, ".docs-sdk/dev-"))
  const lines: string[] = []
  let server: Awaited<ReturnType<typeof serveDev>> | undefined
  let events: Awaited<ReturnType<typeof listen>> | undefined
  try {
    await copyPlayground(root)
    await symlink(resolve(checkout, "node_modules"), resolve(root, "node_modules"), "dir")
    const scope = resolve(root, "docs.inputs.json")
    const settings = (include: string[]) => JSON.stringify({ schemaVersion: 1, include })
    await writeFile(scope, settings(["packages/cli/src"]))
    await mkdir(resolve(root, "unrelated"))
    server = await serveDev(root, { port: 0, log: (line) => lines.push(line) })
    assert.match(lines[0]!, /^Built \d+ pages in \d+ ms/)
    const page = async (path: string) => fetch(new URL(path, server!.url), { redirect: "manual" })

    const overview = await page("/guide/overview/")
    assert.equal(overview.status, 200)
    assert.match(
      await overview.text(),
      /new EventSource\("\/__docs\/events"\)/,
      "pages get the reload script",
    )
    assert.equal((await page("/guide/overview")).status, 308)
    assert.equal((await page("/nowhere/")).status, 404)
    assert.equal((await page("/../package.json")).status, 404, "nothing outside the site is served")
    assert.equal(
      (await page("/manifest.json")).headers.get("content-type"),
      "application/json; charset=utf-8",
    )

    events = await listen(server.url)
    const file = resolve(root, "content/pages/guide/overview.md")
    const original = await readFile(file, "utf8")
    let next = server.next()
    await writeFile(file, `${original}\nLive edit.\n`)
    const edited = await next
    assert.ok(edited.type === "built" && edited.projections)
    assert.ok(edited.pages && edited.pages.reused > 1)
    assert.equal(edited.pages.compiled, 1)
    assert.equal(edited.projections.compiled, 1)
    assert.ok(edited.projections.reused > 1)
    await server.settled()
    assert.equal(events.messages.at(-1)?.type, "built", "open pages are told to reload")
    assert.match(
      await (await page("/guide/overview/")).text(),
      /Live edit\./,
      "the saved change is served",
    )

    // A broken link fails the build: the last good site stays up, and the error names the file and line.
    next = server.next()
    await writeFile(file, `${original}\nSee [nowhere](/guide/nowhere/).\n`)
    await next
    await server.settled()
    const failed = events.messages.at(-1)!
    assert.deepEqual(failed.type === "failed" && [failed.code, failed.source, failed.line], [
      "DOCS_REFERENCE_UNKNOWN",
      "content/pages/guide/overview.md",
      original.split("\n").length + 1,
    ])
    assert.match(
      await (await page("/guide/overview/")).text(),
      /Live edit\./,
      "the last good build is still served",
    )
    const late = await listen(server.url)
    for (let attempt = 0; attempt < 50 && !late.messages.length; attempt++)
      await new Promise((done) => setTimeout(done, 20))
    assert.equal(
      late.messages[0]?.type,
      "failed",
      "a page opened after the failure sees it at once",
    )
    late.close()

    next = server.next()
    await writeFile(file, original)
    assert.equal((await next).type, "built")

    // An edited helper of docs.config.ts takes effect without restarting.
    const helper = (await readFile(resolve(root, "content/cli-reference.ts"), "utf8")).replace(
      "Run an operation by ID",
      "Call an operation by ID",
    )
    next = server.next()
    await writeFile(resolve(root, "content/cli-reference.ts"), helper)
    assert.equal((await next).type, "built")
    await server.settled()
    assert.match(await (await page("/cli/commands/")).text(), /Call an operation by ID/)
    const outside = resolve(root, "unrelated/note.txt")
    const count = lines.length
    await writeFile(outside, "one")
    await server.settled()
    assert.equal(lines.length, count, "unselected files do not schedule a rebuild")
    next = server.next()
    await writeFile(scope, settings(["packages/cli/src", "unrelated"]))
    assert.equal((await next).type, "built")
    await server.settled()
    next = server.next()
    await writeFile(outside, "two")
    assert.equal(
      (await next).type,
      "built",
      "changing the selection subscribes existing directories",
    )
    await server.settled()
    next = server.next()
    await writeFile(scope, settings(["packages/cli/src"]))
    assert.equal((await next).type, "built")
    await server.settled()
    const reduced = lines.length
    await writeFile(outside, "three")
    await server.settled()
    assert.equal(lines.length, reduced, "removing a directory stops its rebuilds")
    assert.ok(lines.every((line) => !line.includes("undefined")))
  } finally {
    events?.close()
    await server?.close()
    await rm(root, { recursive: true, force: true })
  }
})

test(
  "dev catches a CommonJS edit made as the initial build finishes",
  { timeout: 60_000 },
  async (t) => {
    await mkdir(".docs-sdk", { recursive: true })
    const root = await mkdtemp(resolve(".docs-sdk/dev-startup-"))
    let server: Awaited<ReturnType<typeof serveDev>> | undefined
    t.after(async () => {
      await server?.close()
      await rm(root, { recursive: true, force: true })
    })
    const pages = resolve(root, "content/pages/guide")
    await mkdir(pages, { recursive: true })
    const helper = resolve(root, "site-title.cjs")
    await writeFile(resolve(root, "package.json"), '{"type":"module"}')
    await writeFile(
      resolve(root, "docs.config.ts"),
      'import site from "./site-title.cjs"; export default { site }',
    )
    await writeFile(helper, 'module.exports = { title: "Initial title" }')
    await writeFile(resolve(pages, "start.md"), "# Start\n\nContent.")
    let edited = false
    let rebuilt!: () => void
    const publication = new Promise<void>((done) => {
      rebuilt = done
    })
    server = await serveDev(root, {
      port: 0,
      log(line) {
        if (!line.startsWith("Built")) return
        if (edited) return rebuilt()
        edited = true
        writeFileSync(helper, 'module.exports = { title: "Edited during startup" }')
      },
    })
    const url = new URL("/guide/start/", server.url)
    const expected = /<title>Start · Edited during startup<\/title>/
    await publication
    const html = await (await fetch(url)).text()
    assert.match(html.match(/<title>[^<]*<\/title>/)?.[0] ?? "", expected)
  },
)

test("dev refreshes native CommonJS configuration without moving the site URL", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/dev-commonjs-"))
  let close: (() => Promise<void>) | undefined
  t.after(async () => {
    await close?.()
    await rm(root, { recursive: true, force: true })
  })
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(
    resolve(root, "docs.config.ts"),
    'import site from "./site-title.cjs"; export default { site }',
  )
  const helper = resolve(root, "site-title.cjs")
  const title = (value: string) =>
    writeFile(helper, "module.exports = { title: " + JSON.stringify(value) + " }")
  await title("First title")
  const page = resolve(pages, "overview.md")
  await writeFile(page, "# Overview\n\nOriginal.")
  await writeFile(resolve(pages, "install.md"), "# Install\n\nUnchanged.")
  const server = await serveDev(root, { port: 0, log() {} })
  close = server.close
  const events = await listen(server.url)
  close = async () => {
    events.close()
    await server.close()
  }
  const url = new URL("/guide/overview/", server.url)
  const read = async () => (await fetch(url)).text()
  assert.match(await read(), /<title>Overview · First title<\/title>/)

  let next = server.next()
  await title("Second title")
  assert.equal((await next).type, "built")
  await server.settled()
  assert.match(await read(), /<title>Overview · Second title<\/title>/)
  assert.equal(events.messages.at(-1)?.type, "built")

  next = server.next()
  await writeFile(page, "# Overview\n\n[Broken link](/guide/absent/)")
  const failed = await next
  assert.ok(failed.type === "failed" && failed.code === "DOCS_REFERENCE_UNKNOWN")
  await server.settled()
  assert.match(await read(), /<title>Overview · Second title<\/title>[^]*Original\./)
  assert.equal(events.messages.at(-1)?.type, "failed")

  next = server.next()
  await writeFile(page, "# Overview\n\nEdited in the same builder.")
  const edited = await next
  assert.equal(edited.type, "built")
  assert.ok(edited.type === "built" && (edited.pages?.reused ?? 0) > 0)
  await server.settled()
  assert.match(await read(), /Edited in the same builder/)

  next = server.next()
  await title("Third title")
  assert.equal((await next).type, "built")
  await server.settled()
  assert.match(await read(), /<title>Overview · Third title<\/title>/)
  assert.equal(events.messages.at(-1)?.type, "built")
})

test("dev serves the mount path and content of the active publication after rollback", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/dev-rollback-"))
  let close: (() => Promise<void>) | undefined
  t.after(async () => {
    await close?.()
    await rm(root, { recursive: true, force: true })
  })
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  const config = resolve(root, "docs.config.ts")
  const page = resolve(pages, "start.md")
  async function edit(prefix: string, title: string) {
    await writeFile(
      config,
      'export default { site: { url: "https://example.test/' + prefix + '" } }',
    )
    await writeFile(page, "# " + title)
  }
  await edit("original", "Original publication")
  const server = await serveDev(root, { port: 0, log() {} })
  close = server.close
  const request = (path: string) => fetch(new URL(path, server.url), { redirect: "manual" })

  async function readEdition(prefix: string, other: string, title: string) {
    const redirect = await request("/?view=reader")
    assert.equal(redirect.status, 302)
    assert.equal(redirect.headers.get("location"), `/${prefix}/?view=reader`)
    const response = await request(`/${prefix}/guide/start/`)
    assert.equal(response.status, 200)
    assert.ok((await response.text()).includes(title))
    assert.equal((await request(`/${other}/guide/start/`)).status, 404)
    const manifest = (await (await request(`/${prefix}/manifest.json`)).json()) as {
      basePath: string
      buildRevision: unknown
    }
    assert.equal(manifest.basePath, "/" + prefix)
    return manifest.buildRevision as string
  }

  const original = await readEdition("original", "latest", "Original publication")
  const next = server.next()
  await edit("latest", "Latest publication")
  assert.equal((await next).type, "built")
  await server.settled()
  const latest = await readEdition("latest", "original", "Latest publication")
  await rollbackPublication(root, { revision: original, expectedCurrent: latest })
  assert.equal(await readEdition("original", "latest", "Original publication"), original)
  await rollbackPublication(root, { revision: latest, expectedCurrent: original })
  assert.equal(await readEdition("latest", "original", "Latest publication"), latest)
})

test("dev keeps inspection available without injecting the DevTools toolbar", async (t) => {
  const dir = resolve(".docs-sdk")
  await mkdir(dir, { recursive: true })
  const root = await mkdtemp(resolve(dir, "markdown-site-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, "content/pages/guide/start.md"),
    "# Markdown only\n\nHello from a file.",
  )
  const { serveDev } = await import("@docs-sdk-dev/site")
  const dev = await serveDev(root, { port: 0 })
  try {
    const page = await fetch(new URL("/guide/start/", dev.url))
    assert.equal(page.status, 200)
    const html = await page.text()
    assert.match(html, /Hello from a file/)
    assert.doesNotMatch(html, /Inspect this page|docs-dev-toolbar/)
    const inspector = await fetch(new URL("/__docs/inspect?route=/guide/start/", dev.url))
    assert.equal(inspector.status, 200)
    const details = await inspector.text()
    assert.match(details, /content\/pages\/guide\/start\.md/)
    assert.match(details, /document:guide\/start · authored · no recorded verifier check/)
    assert.equal((await fetch(new URL("/__docs/inspect?route=/missing/", dev.url))).status, 404)
  } finally {
    await dev.close()
  }
})

test("SSR dev builds a request renderer without prebuilding page HTML and refreshes on save", async (t) => {
  const directory = resolve(".docs-sdk")
  await mkdir(directory, { recursive: true })
  const root = await mkdtemp(resolve(directory, "request-dev-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  const source = resolve(root, "content/pages/guide/start.md")
  await writeFile(
    source,
    "# Request-time guide\n\nFirst version.\n\n```ts\nconst count = 42\n```\n",
  )
  const lines: string[] = []
  const server = await serveDev(root, {
    ssr: true,
    port: 0,
    workbench: true,
    log: (line) => lines.push(line),
  })
  try {
    const page = () => fetch(new URL("/guide/start/", server.url))
    const site = resolve(root, ".docs-sdk/dev-ssr/dist/site")
    await assert.rejects(readFile(resolve(site, "guide/start/index.html")), { code: "ENOENT" })
    const first = await page()
    assert.equal(first.status, 200)
    const html = await first.text()
    assert.match(html, /First version\./)
    assert.match(html, /docs-dev-toolbar/)
    assert.match(html, /data-docs-code-frame/)
    const { buildRevision } = JSON.parse(
      await readFile(resolve(site, "manifest.json"), "utf8"),
    ) as { buildRevision: string }
    const manifest = resolve(root, ".docs-sdk/dev-ssr/dist/server", buildRevision, "manifest.json")
    assert.equal(Object.hasOwn(JSON.parse(await readFile(manifest, "utf8")), "codeBlocks"), false)
    const next = server.next()
    await writeFile(source, "# Request-time guide\n\nSecond version.\n")
    const result = await next
    assert.equal(result.type, "built")
    assert.match(await (await page()).text(), /Second version\./)
    assert.equal((await fetch(new URL("/missing/", server.url))).status, 404)

    // Workbench publishes before replying. The watcher must not publish the
    // same atomic write again, even when creating the first configuration.
    await server.settled()
    lines.length = 0
    const layout = await fetch(new URL("/__docs/workbench/chrome-layout", server.url), {
      method: "POST",
      headers: { "content-type": "application/json", origin: new URL(server.url).origin },
      body: JSON.stringify({
        revision: "missing",
        changes: { article: [{ href: "/guide/start/", label: "Start here" }] },
      }),
    })
    assert.equal(layout.status, 200, await layout.text())
    assert.match(await (await page()).text(), /Start here/)
    await server.settled()
    assert.equal(
      lines.filter((line) => line.startsWith("Prepared SSR for")).length,
      1,
      lines.join("\n"),
    )
  } finally {
    await server.close()
  }
})

test("dev reports whether a page changed since an earlier publication", async (t) => {
  await mkdir(".docs-sdk", { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/dev-changed-"))
  let close: (() => Promise<void>) | undefined
  t.after(async () => {
    await close?.()
    await rm(root, { recursive: true, force: true })
  })
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(resolve(root, "package.json"), '{"type":"module"}')
  await writeFile(
    resolve(root, "docs.config.ts"),
    'export default { site: { url: "https://example.test/docs" } }',
  )
  const edited = resolve(pages, "edited.md")
  await writeFile(edited, "# Edited\n\nOriginal.")
  await writeFile(resolve(pages, "other.md"), "# Other\n\nUnchanged.")
  const server = await serveDev(root, { port: 0, log() {} })
  close = server.close
  const html = await (await fetch(new URL("/docs/guide/other/", server.url))).text()
  const first = /<meta name="docs-build" content="([a-f0-9]{64})"/.exec(html)?.[1]
  assert.ok(first)
  assert.ok(html.includes(`let served = "${first}"`), "the dev script knows the served revision")

  const next = server.next()
  await writeFile(edited, "# Edited\n\nRevised.")
  const built = await next
  assert.ok(built.type === "built" && built.revision)
  assert.match(built.revision, /^[a-f0-9]{64}$/)
  assert.notEqual(built.revision, first)
  await server.settled()
  const second = built.revision

  async function changed(path: string, since: string) {
    const response = await fetch(
      new URL("/__docs/changed?" + new URLSearchParams({ path, since }), server.url),
    )
    assert.equal(response.status, 200)
    return ((await response.json()) as { changed: boolean }).changed
  }
  assert.equal(await changed("/docs/guide/other/", first), false, "an untouched page is the same")
  assert.equal(await changed("/docs/guide/edited/", first), true, "the edited page changed")
  assert.equal(await changed("/docs/guide/edited/", second), false, "the current revision")
  assert.equal(await changed("/docs/guide/other/", "0".repeat(64)), true, "a missing revision")
  assert.equal(await changed("/docs/guide/other/", "latest"), true, "not a revision")
  assert.equal(await changed("/docs/guide/absent/", first), true, "a missing page")
  assert.equal(await changed("/guide/other/", first), true, "a path outside the mount path")
  // Without the guard, this would compare the current publication's page with itself.
  assert.equal(
    await changed(`/docs/../${second}/guide/other/`, first),
    true,
    "a path that leaves the earlier publication",
  )
  assert.equal(await changed("/docs/%E0%A4%A/", first), true, "a malformed path")
})

test("cold SSR serves nested routes before publishing whole-site indexes", async (t) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/cold-dev-"))
  t.after(() => rm(root, { force: true, recursive: true }))
  await mkdir(resolve(root, "content/pages/guide"), { recursive: true })
  await writeFile(
    resolve(root, "content/pages/guide/start.md"),
    "# Getting started\n\nFirst body.\n",
  )
  await writeFile(resolve(root, "content/pages/guide/next.md"), "# Next steps\n\nSecond body.\n")
  const server = await serveDev(root, { ssr: true, port: 0 })
  try {
    const get = async (path: string) => {
      const response = await fetch(new URL(path, server.url))
      assert.equal(response.status, 200)
      return response.text()
    }
    const [first, repeat] = await Promise.all([get("/guide/start/"), get("/guide/start/")])
    assert.match(first, /First body\./)
    assert.match(first, /Next steps/)
    assert.match(repeat, /First body\./)
    assert.match(await get("/guide/next/"), /Second body\./)
    const manifest = resolve(root, ".docs-sdk/dev-ssr/dist/site/manifest.json")
    await assert.rejects(readFile(manifest), { code: "ENOENT" })
    assert.equal(JSON.parse(await get("/manifest.json")).documents.length, 2)
    assert.match(await get("/search.json"), /Second body/)
  } finally {
    await server.close()
  }
})

test("cold SSR compiles includes but defers errors in unrelated page bodies until a full build", async (t) => {
  await mkdir(resolve(".docs-sdk"), { recursive: true })
  const root = await mkdtemp(resolve(".docs-sdk/cold-include-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const pages = resolve(root, "content/pages/guide")
  await mkdir(pages, { recursive: true })
  await writeFile(resolve(pages, "intro.mdx"), '# Intro\n\n<Include ref="guide/shared" />\n')
  await writeFile(resolve(pages, "shared.md"), "# Shared\n\nIncluded text.\n")
  const broken = resolve(pages, "unfinished.mdx")
  await writeFile(broken, '# Unfinished\n\n<Include ref="guide/missing" />\n')
  const server = await serveDev(root, { ssr: true, port: 0 })
  try {
    const page = () => fetch(new URL("/guide/intro/", server.url))
    assert.match(await (await page()).text(), /Included text/)
    const failure = server.next()
    assert.equal((await fetch(new URL("/manifest.json", server.url))).status, 503)
    assert.equal((await failure).type, "failed")
    const rebuilt = server.next()
    await writeFile(broken, "# Finished\n\nReady.\n")
    assert.equal((await rebuilt).type, "built")
    assert.match(await (await page()).text(), /Finished/)
  } finally {
    await server.close()
  }
})
