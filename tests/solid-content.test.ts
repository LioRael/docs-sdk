import test from "node:test"
import { createCitation, SectionCitation } from "./fixtures/citation-primitive.ts"
import assert from "node:assert/strict"
import { renderToString } from "@solidjs/web"
import {
  CodeBlock,
  Heading,
  Table,
  createCodeBlockBehavior,
  createHeadingBehavior,
  createChoiceBehavior,
} from "@docs-sdk-dev/solid/content"
import { createDocumentNavigationActions } from "@docs-sdk-dev/solid/agent"
import { compileMarkdown } from "../packages/core/src/markdown.ts"
import { componentRegistry, defineComponent } from "@docs-sdk-dev/core"

test("a host composes semantic content without Site, a DOM, or a theme", async () => {
  let written: string | undefined
  const write = async (text: string) => {
    written = text
  }
  const behavior = createCodeBlockBehavior(
    () => ({ language: "sh", title: "Run", value: "echo '<fixture>'\nexit 0" }),
    write,
  )
  const html = renderToString(() => [
    Heading.Root({ depth: 3, anchor: "install", children: "Install" }),
    Table.Root({
      get children() {
        return Table.Body({
          get children() {
            return Table.Row({
              get children() {
                return Table.Cell({ children: "sh" })
              },
            })
          },
        })
      },
    }),
    CodeBlock.Root({
      behavior,
      get children() {
        return [
          CodeBlock.Header({
            get children() {
              return CodeBlock.Title()
            },
          }),
          CodeBlock.Viewport({
            get children() {
              return CodeBlock.Content()
            },
          }),
          CodeBlock.CopyTrigger({ children: "Copy code" }),
        ]
      },
    }),
  ])
  assert.match(html, /<h3[^>]*id="install"[^>]*>Install<\/h3>/)
  assert.match(html, /<td[^>]*>sh<\/td>/)
  assert.match(html, /echo '&lt;fixture>'/)
  assert.match(html, /<button[^>]*>Copy code<\/button>/)
  assert.equal(behavior.selectLine(0), false)
  assert.equal(behavior.selectLine(2), true)
  await behavior.copy()
  assert.equal(written, "echo '<fixture>'\nexit 0")
  await createHeadingBehavior(
    "Résultat",
    () => new URL("https://example.org/guide/?v=1"),
    write,
  ).copy()
  assert.equal(written, "https://example.org/guide/?v=1#R%C3%A9sultat")
})

test("package choices and Agent navigation honor the current host view", () => {
  let current = "bun"
  const choice = createChoiceBehavior(["npm", "bun"], {
    current: () => current,
    available: (name) => name === "bun",
    select: (name) => {
      current = name
    },
  })
  assert.equal(choice.selected(), "bun")
  assert.equal(choice.select("npm"), false)
  assert.equal(choice.select("unknown"), false)
  assert.equal(current, "bun")
  let allowed = true
  const visited: string[] = []
  const nav = createDocumentNavigationActions(
    () => (allowed ? [{ label: "API", href: "/api/", kind: "document" }] : []),
    (href) => visited.push(href),
  )
  assert.deepEqual(nav.open("/api/"), { ok: true })
  allowed = false
  assert.deepEqual(nav.open("/api/"), { ok: false, reason: "unavailable" })
  assert.deepEqual(visited, ["/api/"])
})

test("a static component keeps its projection and omits the mount and module dependency", () => {
  const registry = componentRegistry([
    defineComponent({
      name: "Counter",
      web: "site/counter.tsx",
      activation: "static",
      markdown: () => "The count is 3.",
    }),
  ])
  const artifact = compileMarkdown(
    "<Counter />",
    "intro.mdx",
    undefined,
    1,
    undefined,
    undefined,
    registry,
  )
  assert.equal(artifact.markdown, "The count is 3.")
  assert.match(artifact.html, /The count is 3/)
  assert.doesNotMatch(artifact.html, /data-docs-island/)
  assert.equal(artifact.islands, undefined)
  assert.deepEqual(artifact.losses, [])
})

test("a custom renderer preserves the registered activation boundary and supplied slot", async () => {
  const { checkRenderedContent } = await import("@docs-sdk-dev/web/content-anchors")
  const html =
    '<div data-docs-island data-docs-component="Counter" data-docs-props="{}"><span hidden data-docs-children>Help</span>Fallback</div>'
  const artifact = {
    html,
    islands: [{ name: "Counter", module: "counter.ts" }],
    provenance: [],
  } as unknown as import("@docs-sdk-dev/core").Artifact
  checkRenderedContent(artifact, "<aside>" + html + "</aside>")
  assert.throws(() => checkRenderedContent(artifact, "Fallback"), { code: "DOCS_RENDERER_ISLAND" })
  assert.throws(
    () => checkRenderedContent(artifact, html.replace("data-docs-children", "data-other")),
    { code: "DOCS_RENDERER_ISLAND" },
  )
})

test("playground actions recheck host authorization and release stale references", async () => {
  const { createPlaygroundActions } = await import("@docs-sdk-dev/solid/agent")
  const { createPlaygroundBehavior } = await import("@docs-sdk-dev/solid/content/playground")
  const controls = {
    export: "Demo",
    source: "demo.tsx",
    props: [{ name: "message", kind: "text", type: "string", value: "first" }],
  } as const
  let allowed = true
  const behavior = createPlaygroundBehavior(() => controls)
  const bridge = createPlaygroundActions((request) => request.action === "inspect" || allowed)
  const remove = bridge.register({
    name: "demo",
    active: () => true,
    behavior,
    controls: controls.props,
  })
  const { ref } = bridge.actions.list()[0]!
  assert.deepEqual(bridge.actions.set(ref, "message", "second"), { ok: true })
  allowed = false
  assert.deepEqual(bridge.actions.reset(ref), { ok: false })
  assert.equal(behavior.values().message, "second")
  remove()
  assert.deepEqual(bridge.actions.list(), [])
  assert.deepEqual(bridge.actions.set(ref, "message", "third"), { ok: false })
})

test("a third-party primitive and behavior use the host citation writer without a Site registry", async () => {
  let copied = ""
  const citation = createCitation(
    "Compiler reference",
    "api",
    () => new URL("https://example.org/reference/"),
    async (text) => {
      copied = text
    },
  )
  const html = renderToString(() =>
    SectionCitation({ title: "Compiler reference", behavior: citation }),
  )
  assert.match(html, /<h3[^>]*id="api"/)
  assert.match(html, /<button[^>]*>Copy citation<\/button>/)
  await citation.copy()
  assert.equal(copied, "Compiler reference — https://example.org/reference/#api")
})
