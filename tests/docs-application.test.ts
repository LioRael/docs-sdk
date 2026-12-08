import assert from "node:assert/strict"
import test from "node:test"
import { createDocumentationEvents } from "@docs-sdk-dev/core/events"
import { documentKey, type Manifest } from "@docs-sdk-dev/reader"
import { createDocs } from "@docs-sdk-dev/web/application"
import { createDocsRuntime, type RuntimeReader } from "@docs-sdk-dev/web/runtime"

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

function entry(id: string, locale = "en"): Manifest["documents"][number] {
  const identity = { scope: "guide", id, dimensions: { locale } }
  return {
    key: documentKey(identity),
    identity,
    route: `/guide/${id}/`,
    title: id,
    mode: "markdown",
    markdown: id + "/page.md",
    sections: [{ id: "intro", markdown: id + "/intro.md", provenance: [] }],
    provenance: [],
  }
}

function publication(
  buildRevision: string,
  documents: Manifest["documents"],
  readText: RuntimeReader["readText"] = async (path) => path,
): RuntimeReader {
  return { manifest: { schemaVersion: 1, buildRevision, documents }, readText }
}

test("page descriptors serialize without body reads and section prefetch is local to the pin", async () => {
  const reads: string[] = []
  const events: string[] = []
  const channel = createDocumentationEvents("client")
  channel.subscribe((event) => {
    events.push(event.name)
  })
  const navigations: string[] = []
  const reader = publication("r1", [entry("setup")], async (path) => {
    reads.push(path)
    return "Only the requested section"
  })
  const runtime = createDocsRuntime({
    reader,
    events: channel,
    router: {
      href: (href) => "/help" + href,
      navigate: (href) => {
        navigations.push(href)
      },
    },
  })
  const request = { identity: "guide/setup", context: { locale: "en" } }
  const result = runtime.resolvePage(request)
  assert.equal(result.status, "exact")
  assert.equal(result.document.title, "setup")
  assert.equal(result.revision, "r1")
  assert.equal(result.toJSON().capabilities.compiled, false)
  assert.deepEqual(JSON.parse(JSON.stringify(result)).document.identity, result.document.identity)
  assert.deepEqual(reads, [])
  result.actions.navigate?.()
  assert.deepEqual(navigations, ["/help/guide/setup/"])

  assert.equal(await runtime.prefetch(request, { section: "intro" }), "exact")
  assert.deepEqual(reads, ["setup/intro.md"])
  assert.deepEqual(events, [])
  assert.equal((await result.read("intro"))?.markdown, "Only the requested section")
  assert.deepEqual(reads, ["setup/intro.md"])
  assert.deepEqual(events, ["section.read"])

  assert.equal(
    runtime.resolvePage({ ...request, context: { locale: "fr" } }).status,
    "unsupported-context",
  )
  assert.equal(
    runtime.resolvePage({
      ...request,
      context: { locale: "fr" },
      fallback: { locale: "en" },
    }).status,
    "fallback",
  )
  runtime.dispose()
  await assert.rejects(result.read(), { name: "AbortError" })
  assert.throws(() => runtime.resolvePage(request), { name: "AbortError" })
})

test("named outline policies render the same selected reading projection without reopening the document", async () => {
  const document = entry("notes")
  const alternate = {
    ...document,
    markdown: "notes/detailed.md",
    sections: [
      {
        ...document.sections[0]!,
        headings: [{ id: "advanced-setup", text: "Advanced setup", depth: 2 }],
      },
    ],
  }
  const reader = publication("r1", [
    {
      ...document,
      contextDefaults: { detail: "brief" },
      contextVariants: [
        {
          context: { detail: "advanced" },
          markdown: alternate.markdown,
          sections: alternate.sections,
        },
      ],
    },
  ])
  reader.manifest.dimensionDeclarations = [
    {
      owner: { kind: "project" },
      source: "docs.config.ts",
      definitions: {
        detail: { kind: "preference", default: "brief", values: ["brief", "advanced"] },
      },
    },
  ]
  reader.manifest.outlineViews = { headings: { include: ["heading"] } }
  const runtime = createDocsRuntime({ reader })
  runtime.reader.projection = () => {
    throw new Error("Do not resolve the selected projection again.")
  }
  const resolved = runtime.resolvePage({
    identity: document.identity,
    context: { detail: "advanced" },
  })
  assert.equal(resolved.status, "exact")
  if (resolved.status !== "exact") return
  assert.equal(resolved.document.markdown, alternate.markdown)
  runtime.reader.outline = () => {
    throw new Error("Do not resolve the reading again.")
  }
  assert.deepEqual(
    resolved.selectOutline("headings").map(({ anchor }) => anchor),
    ["advanced-setup"],
  )
  assert.deepEqual(resolved.selectOutline("missing"), [])
  const read = runtime.reader.read
  runtime.reader.read = (input) => {
    assert.equal(input, resolved.document)
    return read(resolved.document)
  }
  assert.equal((await resolved.read())?.markdown, alternate.markdown)
  assert.equal(await read({ ...resolved.document, markdown: "uncaptured.md" }), null)
})

test("an aborted reader does not interrupt a shared prefetch and rejected artifacts retry", async () => {
  let retry = 0
  const pending = deferred<string>()
  const load = deferred<void>()
  const doc = entry("setup")
  const runtime = createDocsRuntime({
    reader: publication("r1", [doc], async (path) => {
      if (path.endsWith("/page.md")) {
        if (++retry === 1) throw new Error("network failed")
        return "retried"
      }
      load.resolve()
      return pending.promise
    }),
  })
  const page = runtime.resolvePage({ identity: doc.identity })
  assert.equal(page.status, "exact")
  const cancellation = new AbortController()
  const first = page.read("intro", { signal: cancellation.signal })
  const second = page.read("intro")
  await load.promise
  cancellation.abort()
  await assert.rejects(first, { name: "AbortError" })
  pending.resolve("still available")
  assert.equal((await second)?.markdown, "still available")
  await assert.rejects(page.read(), /network failed/)
  assert.equal((await page.read())?.markdown, "retried")
  runtime.dispose()
})

test("request views isolate authorization, preferences and caches across refreshes", async () => {
  const publicDoc = entry("setup")
  const restrictedDoc = entry("internal")
  const events: string[] = []
  const channel = createDocumentationEvents("server")
  channel.subscribe((event) => {
    events.push(event.name)
  })
  let revision = "r1"
  let disposals = 0
  let preferenceReads = 0
  const app = createDocs({
    publication: () => publication(revision, [publicDoc]),
    host: {
      access(request, publicView) {
        const account = request.headers.get("x-test-account")
        if (!account) return null
        return {
          publication: publication(
            publicView.manifest.buildRevision,
            account === "admin" ? [publicDoc, restrictedDoc] : [publicDoc],
            async (path) => account + ":" + path,
          ),
          context: { locale: "en" },
          dispose: () => disposals++,
        }
      },
      persistence(request) {
        return { account: request.headers.get("x-test-account") + ":" + ++preferenceReads }
      },
      events: channel,
    },
  })
  const makeRequest = (account: string) =>
    new Request("https://example.com/help/", {
      headers: { "x-test-account": account },
    })
  const request = { identity: "guide/setup" }
  const [admin, guest] = await Promise.all([
    app.forRequest(makeRequest("admin")),
    app.forRequest(makeRequest("guest")),
  ])
  assert.equal(admin.resolvePage({ identity: "guide/internal" }).status, "exact")
  assert.equal(guest.resolvePage({ identity: "guide/internal" }).status, "not-found")
  const userPage = (scope: typeof admin) => {
    const page = scope.resolvePage(request)
    assert.equal(page.status, "exact")
    assert.equal(page.access, "protected")
    return page
  }
  assert.equal((await userPage(admin).read())?.markdown, "admin:setup/page.md")
  assert.equal((await userPage(guest).read())?.markdown, "guest:setup/page.md")
  assert.deepEqual(events, [])
  assert.deepEqual(await admin.preferences(), await admin.preferences())
  assert.notDeepEqual(await admin.preferences(), await guest.preferences())
  assert.equal(preferenceReads, 2)

  revision = "r2"
  const refreshed = await app.open()
  assert.equal(refreshed.revision, "r2")
  assert.equal(admin.revision, "r1")
  const denied = await app.forRequest(makeRequest(""))
  assert.equal(denied.resolvePage(request).status, "denied")
  assert.equal(denied.runtime, undefined)
  admin.dispose()
  guest.dispose()
  denied.dispose()
  refreshed.dispose()
  assert.equal(disposals, 2)
})

test("cancelled authorization disposes a late view and rejects mixed revisions", async () => {
  const pending = deferred<{
    publication: RuntimeReader
    dispose: () => void
  }>()
  const started = deferred<void>()
  const disposed = deferred<void>()
  const app = createDocs({
    publication: publication("current", []),
    host: {
      access() {
        started.resolve()
        return pending.promise
      },
    },
  })
  const cancellation = new AbortController()
  const request = app.forRequest(
    new Request("https://example.com/", { signal: cancellation.signal }),
  )
  await started.promise
  cancellation.abort()
  await assert.rejects(request, { name: "AbortError" })
  pending.resolve({ publication: publication("current", []), dispose: disposed.resolve })
  await disposed.promise

  const stale = createDocs({
    publication: publication("current", []),
    host: { access: () => ({ publication: publication("previous", []) }) },
  })
  await assert.rejects(stale.forRequest(new Request("https://example.com/")), /does not match/)
})

test("a Site host can present access status before building an authorized projection", async () => {
  let projections = 0
  const doc = entry("setup")
  const app = createDocs({
    publication: publication("current", [doc]),
    host: {
      access: () => ({
        revision: "current",
        state: { account: "reader" },
        load() {
          projections++
          return publication("current", [doc])
        },
      }),
    },
  })
  const scope = await app.forRequest(new Request("https://example.com/"))
  assert.deepEqual(scope.state, { account: "reader" })
  assert.equal(projections, 0)
  assert.equal(scope.resolvePage({ identity: doc.identity }).status, "exact")
  assert.equal(scope.resolvePage({ identity: doc.identity }).status, "exact")
  assert.equal(projections, 1)
  scope.dispose()
})
