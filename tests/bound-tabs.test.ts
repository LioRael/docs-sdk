import test from "node:test"
import assert from "node:assert/strict"
import { createCompiler, value, resolveValue } from "@docs-sdk-dev/core"
import { defineContextKey } from "@docs-sdk-dev/core/context"
import { content } from "@docs-sdk-dev/core/content"
import { contentTabValue, createContentTabsModel } from "@docs-sdk-dev/web/choices"
import { contextChoice, observeBoundCase } from "@docs-sdk-dev/web/context-bridge"
import { createContextStore } from "@docs-sdk-dev/core/context"

test("bound panels project an authorized finite context and retain nested read receipts", async () => {
  const pm = defineContextKey({ id: "pm", default: "npm", values: ["npm", "pnpm"] })
  const pkg = value.data("package")
  const tabs = content.tabs({
    bind: pm,
    items: ({ context }) =>
      context.options(pm).map((manager) => ({
        value: manager,
        label: "<" + manager + ">",
        content: content.code(
          value.compute("install", { parts: [manager, pkg, value.context("framework")] }),
        ),
      })),
  })
  const compile = async (read: string[], write: string[]) => {
    const compiler = createCompiler(
      async () => ({ text: "", revision: "test" }),
      undefined,
      undefined,
      {
        contextBridge: {
          keys: [pm, { id: "framework", default: "react", values: ["react", "vue"] }],
          grants: { Tabs: { read, write } },
        },
        values: {
          context: { pm: "npm", framework: "react" },
          data: { package: "<foo>" },
          computed: {
            install: ({ args }) => ({ value: (args as { parts: string[] }).parts.join(" ") }),
          },
        },
      },
    )
    const [doc] = await compiler.collection(
      {
        id: "group",
        scope: "group",
        template: { id: "tpl", source: "tpl.ts", sections: [{ id: "body", build: () => tabs }] },
      },
      [{ id: "doc", title: "Doc", data: {} }],
      { definitionRevision: "v1" },
    )
    return doc!.sections[0]!.artifacts[0]!
  }
  assert.deepEqual(tabs.boundTabs.bind, value.bind(value.context(pm)))
  assert.throws(() => value.bind(pkg), { code: "DOCS_CONTEXT_UNAUTHORIZED" })
  await assert.rejects(compile(["pm", "framework"], []), {
    code: "DOCS_CONTEXT_UNAUTHORIZED",
    location: { source: "tpl.ts" },
  })
  await assert.rejects(compile(["pm"], ["pm"]), { code: "DOCS_CONTEXT_UNAUTHORIZED" })
  const output = await compile(["pm", "framework"], ["pm"])
  assert.ok(output.markdown.includes("npm <foo> react"))
  assert.ok(!output.markdown.includes("pnpm"))
  assert.ok(output.html.includes("&lt;pnpm&gt;"))
  assert.ok(
    output.valueReads?.some((item) => item.ref.kind === "data" && item.ref.key === "package"),
  )
  assert.equal((output.html.match(/data-docs-bound-case=/g) ?? []).length, 2)
  assert.deepEqual(
    resolveValue(
      value.compute("nest", { x: [value.compute("nest", { x: value.data("n") })] }),
      {
        data: { n: 2 },
        computed: { nest: ({ args }) => ({ value: (args as { x: number }).x }) },
      },
      { source: "nested.ts" },
    ).value,
    [2],
  )
})

test("items and dynamic callbacks read data, resources and fragment arguments with the same resolver and receipts", async () => {
  const projection = content.dynamic(({ context, read }) =>
    content.group([
      content.paragraph(
        [
          context.get("pm"),
          read(value.data("name")),
          read(value.resource("demo", "label")),
          read(value.param("unit")),
        ].join(" "),
      ),
    ]),
  )
  const tabs = content.tabs({
    bind: value.bind(value.context("pm")),
    items: ({ context, read }) =>
      context.options("pm").map((pm) => ({
        label: String(read(value.resource("demo", "label"))),
        value: pm,
        content: content.paragraph(String(read(value.param("unit")))),
      })),
  })
  const compile = async (grants: Record<string, { read: string[]; write?: string[] }>) => {
    const compiler = createCompiler(
      async () => ({ text: "", revision: "r" }),
      undefined,
      undefined,
      {
        contextBridge: { keys: [{ id: "pm", default: "npm", values: ["npm", "bun"] }], grants },
        values: {
          data: { name: "Button" },
          resources: { demo: { label: "starter" } },
          params: { unit: "px" },
        },
      },
    )
    return compiler.page({
      file: "virtual.ts",
      sourceRevision: "r",
      scope: "guide",
      id: "callback",
      title: "Callback",
      parts: [projection, tabs],
    })
  }
  const grants = { Dynamic: { read: ["pm"] }, Tabs: { read: ["pm"], write: ["pm"] } }
  const doc = await compile(grants)
  const [dynamic, picker] = doc.sections[0]!.artifacts
  assert.match(dynamic!.markdown, /npm Button starter px/)
  assert.match(dynamic!.html, /bun Button starter px/)
  assert.ok(dynamic!.valueReads?.some((r) => r.ref.kind === "resource" && r.ref.key === "demo"))
  assert.ok(picker!.valueReads?.some((r) => r.ref.kind === "param" && r.ref.key === "unit"))
  await assert.rejects(compile({ ...grants, Dynamic: { read: [] } }), {
    code: "DOCS_CONTEXT_UNAUTHORIZED",
  })
})

test("content tab groups share authorized choices and synchronize bound cases", () => {
  assert.equal(contentTabValue(0, "Bun", { install: true }), "bun")
  assert.equal(contentTabValue(1, "Keyboard", { preference: "input" }), "Keyboard")
  assert.equal(contentTabValue(2, "Details", {}), "2")
  assert.equal(contentTabValue(2, "Details", { value: "details" }), "details")
  const root = createContextStore([
    { id: "runtime", default: "node", values: ["node", "bun", "deno"] },
  ])
  const bridge = root.bridge({ read: ["runtime"], write: ["runtime"] })
  const panels = [
    { value: "node", label: "Node" },
    { value: "bun", label: "Bun" },
  ]
  const source = contextChoice(bridge, "runtime")
  const tabs = createContentTabsModel(panels, source)!
  assert.equal(createContentTabsModel([...panels, panels[0]!], source), undefined)
  assert.equal(tabs.label, "Node / Bun")
  assert.equal(tabs.selected(), "node")
  const selected: (string | null)[] = []
  const visible: boolean[] = []
  const unsubscribe = tabs.subscribe!(() => selected.push(tabs.selected()))
  const unobserve = observeBoundCase(bridge, { runtime: "bun" }, (shown) => visible.push(shown))
  assert.equal(tabs.select("deno"), false)
  assert.equal(tabs.select("bun"), true)
  root.set("runtime", "deno")
  assert.deepEqual(selected, ["bun", null])
  assert.deepEqual(visible, [false, true, false])
  assert.equal(tabs.selected(), null)
  unsubscribe()
  unobserve()
  root.dispose()
})
