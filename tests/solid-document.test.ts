import assert from "node:assert/strict"
import test from "node:test"
import { createComponent } from "solid-js"
import { renderToStream, renderToString } from "@solidjs/web"
import { DocsProvider } from "@docs-sdk-dev/solid"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"
import { Document } from "@docs-sdk-dev/solid/document"
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"
import { Feedback, createFeedbackBehavior } from "@docs-sdk-dev/solid/feedback"
import { documentKey, type Manifest } from "@docs-sdk-dev/reader"

const page = {
  key: documentKey({ scope: "help", id: "start" }),
  route: "/help/start/",
  identity: { scope: "help", id: "start", dimensions: {} },
  title: "Host help",
  description: "Reader description",
  mode: "markdown" as const,
  meta: { audience: "operators", category: "Hidden custom text", updatedAt: "2026-12-01" },
  showMetadata: ["audience"],
  provenance: [
    { source: "content/intro.md", layer: "entry" as const, range: { start: 2, end: 8 } },
  ],
  sections: [
    {
      id: "setup",
      title: "Setup",
      markdown: "setup.md",
      provenance: [],
      headings: [{ id: "setup-note", text: "Setup note", depth: 3 }],
      headingRanges: [[0, 27]] as const,
    },
  ],
  omitted: [],
  markdown: "intro.md",
}
test("an independent Solid SSR host composes a Reader document, source links and optional reading controls", async () => {
  const reads: string[] = []
  const runtime = createDocsRuntime({
    reader: {
      manifest: { schemaVersion: 1, buildRevision: "host", documents: [page] } as Manifest,
      readText: async (path) => {
        reads.push(path)
        return "### Setup note\n\nSet up <host>."
      },
    },
  })
  const mode = createReadingPreferences(
    { mode: { values: ["full", "compact", "private"], default: "full" } },
    {
      read: () => ({ mode: "compact" }),
      change() {},
      allowed: (_, value) => value !== "private",
    },
  )
  const behavior = createFeedbackBehavior({ allowed: (value) => value === "helpful", submit() {} })
  const markup = await renderToStream(
    () =>
      createComponent(DocsProvider, {
        runtime,
        get children() {
          return Document.Root({
            identity: page.identity,
            anchorPrefix: "handbook",
            get children() {
              return [
                Document.Title(),
                Document.Outline({ view: "full" }),
                Document.Description(),
                Document.Metadata(),
                Document.Source({ href: (source) => "/source/" + source.source }),
                Document.LastUpdated({ format: (date) => date.getUTCFullYear().toString() }),
                Document.EditLink({ href: () => "/host-edit", children: "Edit" }),
                Document.Section({ id: "setup" }),
                Reading.Mode({ behavior: mode, label: "Mode" }),
                Reading.Progress({ value: 48, label: "Reading progress" }),
                Feedback.Root({
                  behavior,
                  label: "Did this help?",
                  get children() {
                    return [
                      Feedback.Trigger({ value: "helpful", children: "Yes" }),
                      Feedback.Trigger({ value: "forbidden", children: "No" }),
                      Feedback.Status({ children: (status) => status }),
                    ]
                  },
                }),
              ]
            },
          })
        },
      }),
    { noScripts: true },
  )
  const html = markup.replace(/<!--.*?-->/gs, "")
  assert.deepEqual(reads, ["setup.md"])
  for (const content of [
    "Host help",
    "Reader description",
    "operators",
    "Set up &lt;host>",
    "2026-12-01T00:00:00.000Z",
    'href="/host-edit"',
    'href="#handbook%3Asetup-note"',
    'id="handbook:setup-note"',
    "content/intro.md:2–8",
    'href="/source/content/intro.md"',
    'role="progressbar"',
    'aria-valuenow="48"',
    "Reading progress",
    "Did this help?</legend>",
  ])
    assert.ok(html.includes(content), content)
  assert.match(html, /<option[^>]*value="compact"[^>]*selected/)
  assert.doesNotMatch(html, /Hidden custom text|<dt>updatedAt|<dt>provenance/)
  assert.match(html, /<button[^>]*disabled[^>]*>No<\/button>/)
  const missing = renderToString(() =>
    createComponent(DocsProvider, {
      runtime,
      get children() {
        return Document.Root({
          identity: { scope: "help", id: "absent" },
          fallback: (result) => result.status,
          get children() {
            return Document.Title()
          },
        })
      },
    }),
  )
  assert.match(missing, /not-found/)
})

test("host policy gates preferences and duplicate or unauthorized feedback at action time", async () => {
  let allowed = true
  let value = "full"
  const choice = createReadingPreferences(
    { mode: { values: ["full", "compact"] } },
    {
      read: () => ({ mode: value }),
      change(_, next) {
        value = next
      },
      allowed: () => allowed,
    },
  )
  assert.equal(choice.select("mode", "compact"), true)
  allowed = false
  assert.equal(choice.select("mode", "full"), false)
  assert.equal(choice.select("mode", "removed"), false)
  assert.equal(choice.current("mode"), "compact")
  value = "removed"
  assert.equal(choice.current("mode"), undefined)
  const calls: string[] = []
  let finish!: () => void
  const feedback = createFeedbackBehavior({
    allowed: (name) => name === "yes",
    submit: (name) => {
      calls.push(name)
      return new Promise<void>((resolve) => {
        finish = resolve
      })
    },
  })
  assert.equal(await feedback.send("no"), false)
  const sent = feedback.send("yes")
  assert.equal(await feedback.send("yes"), false)
  finish()
  assert.equal(await sent, true)
  assert.deepEqual(calls, ["yes"])
})

test("reading progress follows the host viewport and stops scheduling after disposal", async () => {
  const { observeReadingProgress } = await import("@docs-sdk-dev/solid/reading")
  const controller = new AbortController()
  const viewport = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ top: 20 }),
    clientTop: 0,
    clientHeight: 100,
  })
  let top = 20
  let frame: FrameRequestCallback | undefined
  const win = Object.assign(new EventTarget(), {
    requestAnimationFrame(next: FrameRequestCallback) {
      frame = next
      return 12
    },
    cancelAnimationFrame() {
      frame = undefined
    },
  })
  const article = {
    ownerDocument: { defaultView: win },
    getBoundingClientRect: () => ({ top, bottom: top + 300, height: 300 }),
  }
  const values: number[] = []
  observeReadingProgress(article as unknown as HTMLElement, (percent) => values.push(percent), {
    signal: controller.signal,
    viewport: viewport as unknown as HTMLElement,
  })
  top = -80
  viewport.dispatchEvent(new Event("scroll"))
  frame?.(0)
  assert.deepEqual(values, [0, 50])
  viewport.dispatchEvent(new Event("scroll"))
  controller.abort()
  assert.equal(frame, undefined)
  viewport.dispatchEvent(new Event("scroll"))
  assert.equal(frame, undefined)
})

test("semantic reference previews resolve the requested edition, read one section on demand and honor host access", async () => {
  const { createReferenceBehavior, classifyLink } = await import("@docs-sdk-dev/web/reference")
  const identity = { ...page.identity, dimensions: { locale: "en" } }
  const published = { ...page, identity, key: documentKey(identity) }
  const reads: string[] = []
  const runtime = createDocsRuntime({
    reader: {
      manifest: { schemaVersion: 1, buildRevision: "host", documents: [published] } as Manifest,
      readText: async (path) => {
        reads.push(path)
        return "A section"
      },
    },
  })
  let allowed = true
  const facts = {
    resolve: async (id: string) => ({
      status: "exact" as const,
      value: {
        variantId: id,
        context: {},
        revision: "f1",
        data: { label: "Counter" },
        provenance: [],
      },
    }),
  }
  const reference = createReferenceBehavior(
    { reader: runtime.reader, facts },
    { href: (item, section) => "/embed" + item.route + "#" + section?.id, allowed: () => allowed },
  )
  const target = { scope: "help", id: "start", section: "setup" }
  const result = await reference.resolve(target, { locale: "en" })
  assert.equal(result.status, "exact")
  if (result.status !== "exact") throw Error("Missing section")
  assert.equal(result.value.href, "/embed/help/start/#setup")
  assert.deepEqual(reads, [])
  assert.equal(await result.value.preview(), "A section")
  assert.deepEqual(reads, ["setup.md"])
  assert.equal((await reference.resolve(target, { locale: "fr" })).status, "unsupported-context")
  assert.equal(
    (await reference.resolve({ ...target, section: "absent" }, { locale: "en" })).status,
    "not-found",
  )
  const fact = await reference.resolve({ entity: "component:counter" })
  assert.equal(fact.status, "exact")
  allowed = false
  assert.equal(await result.value.preview(), undefined)
  assert.equal((await reference.resolve(target, { locale: "en" })).status, "not-found")
  assert.deepEqual(reads, ["setup.md"])
  assert.deepEqual(
    ["#setup", "/help", "//example.org", "mailto:docs@example.org"].map(classifyLink),
    ["anchor", "internal", "external", "external"],
  )
})

test("semantic reference previews select a preference projection without changing document identity", async () => {
  const { createReferenceBehavior } = await import("@docs-sdk-dev/web/reference")
  const requestedPage = {
    ...page,
    contextDefaults: { delivery: "static" },
    contextVariants: [
      {
        context: { delivery: "server" },
        markdown: "intro-server.md",
        sections: [{ ...page.sections[0]!, title: "Server setup", markdown: "setup-server.md" }],
      },
    ],
  }
  const nextIdentity = { ...page.identity, id: "server-only" }
  const next = {
    ...page,
    identity: nextIdentity,
    key: documentKey(nextIdentity),
    route: "/help/server-only/",
    availability: { delivery: "server" },
  }
  const reads: string[] = []
  const manifest: Manifest = {
    schemaVersion: 1,
    buildRevision: "reference-context",
    dimensionDeclarations: [
      {
        owner: { kind: "project" },
        source: "test",
        definitions: {
          delivery: { kind: "preference", values: ["static", "server"], default: "static" },
        },
      },
    ],
    documents: [requestedPage, next],
  }
  const runtime = createDocsRuntime({
    reader: {
      manifest,
      readText: async (path) => {
        reads.push(path)
        return "Read " + path
      },
    },
  })
  const reference = createReferenceBehavior(runtime)
  const result = await reference.resolve(
    { ...page.identity, section: "setup" },
    { delivery: "server" },
  )
  assert.equal(result.status, "exact")
  if (result.status !== "exact") throw Error("Missing server section")
  assert.equal(result.value.title, "Server setup")
  assert.equal(result.value.href, "/help/start/#setup")
  assert.deepEqual(reads, [])
  assert.equal(await result.value.preview(), "Read setup-server.md")
  assert.deepEqual(reads, ["setup-server.md"])
  assert.equal(
    (await reference.resolve(nextIdentity, { delivery: "static" })).status,
    "unsupported-context",
  )
  assert.equal((await reference.resolve(nextIdentity, { delivery: "server" })).status, "exact")
})

test("feedback retries only an allowed failed value and locks only by request", async () => {
  const calls: string[] = []
  let allowed = true
  const state = createFeedbackBehavior({
    once: true,
    allowed: () => allowed,
    submit(value) {
      calls.push(value)
      if (calls.length === 1) throw new Error("offline")
    },
  })
  assert.equal(await state.retry(), false)
  assert.equal(await state.send("helpful"), false)
  allowed = false
  assert.equal(await state.retry(), false)
  allowed = true
  assert.equal(await state.retry(), true)
  assert.equal(await state.retry(), false)
  assert.equal(await state.send("other"), false)
  assert.deepEqual(calls, ["helpful", "helpful"])
  const editable = createFeedbackBehavior({ allowed: () => true, submit() {} })
  assert.equal(await editable.send("first"), true)
  assert.equal(await editable.send("second"), true)
})

test("reference excerpts ignore late responses, distinguish blank text and retry after failure", async () => {
  const { createReferencePreviewLoader } = await import("@docs-sdk-dev/web/reference")
  const states: string[] = []
  let first: AbortSignal | undefined
  let release!: (value: string) => void
  let calls = 0
  const loader = createReferencePreviewLoader(
    async (signal) => {
      calls++
      if (calls === 1) {
        first = signal
        return new Promise<string>((resolve) => {
          release = resolve
        })
      }
      if (calls === 2) return "  "
      if (calls === 3) throw new Error("offline")
      return "Excerpt"
    },
    (state) => states.push(state.status === "ready" ? state.text : state.status),
  )
  const old = loader.open()
  loader.close()
  assert.equal(first?.aborted, true)
  await loader.open()
  release("stale")
  await old
  await loader.open()
  await loader.open()
  assert.deepEqual(states, [
    "loading",
    "loading",
    "empty",
    "loading",
    "error",
    "loading",
    "Excerpt",
  ])
})
