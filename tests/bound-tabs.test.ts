import test from "node:test"
import assert from "node:assert/strict"
import { createCompiler, value, resolveValue } from "@docs-sdk-dev/core"
import { content } from "@docs-sdk-dev/core/content"

test("bound panels project an authorized finite context and retain nested read receipts", async () => {
  const pm = value.context("pm"),
    pkg = value.data("package")
  const tabs = content.tabs({
    bind: value.bind(pm),
    items: ({ context }) =>
      context
        .options("pm")
        .map((manager) => ({
          value: manager,
          label: "<" + manager + ">",
          content: content.code(value.compute("install", { parts: [manager, pkg, value.context("framework")] })),
        })),
  })
  const compile = async (read: string[], write: string[]) => {
    const compiler = createCompiler(async () => ({ text: "", revision: "test" }), undefined, undefined, {
      contextBridge: {
        keys: [
          { id: "pm", default: "npm", values: ["npm", "pnpm"] },
          { id: "framework", default: "react", values: ["react", "vue"] },
        ],
        grants: { Tabs: { read, write } },
      },
      values: {
        context: { pm: "npm", framework: "react" },
        data: { package: "<foo>" },
        computed: { install: ({ args }) => ({ value: (args as { parts: string[] }).parts.join(" ") }) },
      },
    })
    const [doc] = await compiler.collection(
      {
        id: "group",
        scope: "group",
        load: () => [],
        template: { id: "tpl", source: "tpl.ts", sections: [{ id: "body", build: () => tabs }] },
      },
      [{ id: "doc", title: "Doc", data: {} }],
      { definitionRevision: "v1" },
    )
    return doc!.sections[0]!.artifacts[0]!
  }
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
  assert.ok(output.valueReads?.some((item) => item.ref.kind === "data" && item.ref.key === "package"))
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
