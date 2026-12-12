import { buildSemanticIndex, createCompiler, documentMarkdown, readPage } from "@docs-sdk-dev/core"
import { defineTemplate } from "@docs-sdk-dev/core/authoring"
import { maxInput, names, type Draft, type Language } from "./playground-model"

export async function compile(draft: Draft, language: Language) {
  const { source, framework, packageManager, text } = draft
  if (text.length > maxInput) throw Error("Oversized draft")
  const file = source === "json" ? "guide/counter.doc.json" : "guide/counter.md"
  const named = {
    framework: names[framework],
    state: framework === "solid" ? "createSignal" : "useState",
    install: [
      packageManager,
      packageManager === "npm" ? "install" : "add",
      "@ui-sdk/" + framework,
      "@ui-sdk/core",
    ].join(" "),
  }
  const compiler = createCompiler(
    async (path) => {
      if (path !== file) throw Error("Draft cannot read " + path)
      return { text, revision: "draft" }
    },
    undefined,
    undefined,
    { values: { named } },
  )
  const zh = language === "zh-CN"
  const entries = [
    {
      id: "button",
      title: zh ? "按钮" : "Button",
      data: {
        purpose: zh ? "执行一次操作，例如保存表单。" : "Run an action, such as saving a form.",
      },
    },
    {
      id: "toggle",
      title: zh ? "切换按钮" : "Toggle",
      data: {
        purpose: zh
          ? "在两种状态之间切换，例如加粗文本。"
          : "Switch a setting on or off, such as bold text.",
      },
    },
  ]
  const pages =
    source === "template"
      ? await compiler.collection(
          {
            id: "controls",
            scope: "guide",
            template: defineTemplate<{ purpose: string }>({
              id: "controls",
              source: "controls.template.ts",
              sections: { usage: text },
            }),
          },
          entries,
          { definitionRevision: "draft", conditionContext: { framework, packageManager } },
        )
      : [await compiler.page(readPage(file, text, file))]
  // Local references only. No revisions from this transient graph are published.
  const revisions = new Map<string, string>()
  const { index } = buildSemanticIndex(pages, {
    digest(value) {
      if (!revisions.has(value)) revisions.set(value, String(revisions.size))
      return revisions.get(value)!
    },
  })
  const files: Record<string, string> = {
    "content/pages/value.json": JSON.stringify(named, null, 2) + "\n",
  }
  if (source === "template") {
    files["content/pages/controls.template.ts"] = [
      'import { defineTemplate } from "@docs-sdk-dev/core/authoring"',
      "",
      "export default defineTemplate({ sections: { usage: " + JSON.stringify(text) + " } })",
      "",
    ].join("\n")
    for (const entry of entries) {
      const path = entry.id === "button" ? "index.md" : "guide/toggle.md"
      files["content/pages/" + path] = [
        "---",
        "template: controls",
        "data: " + JSON.stringify(entry.data),
        "---",
        "# " + entry.title,
        "",
      ].join("\n")
    }
  } else {
    files[source === "json" ? "content/pages/index.doc.json" : "content/pages/index.md"] = text
  }
  return {
    files,
    install: named.install,
    pages: pages.map((page) => ({
      title: page.title,
      markdown: documentMarkdown(page),
      html: page.sections
        .flatMap((section) => section.artifacts.map((artifact) => artifact.html))
        .join("\n"),
    })),
    semantic: JSON.stringify(
      {
        context: { framework, packageManager },
        entities: index.entities.map(({ id, type }) => ({ id, type })),
        relations: index.relations.map(({ type, source, target, order }) => ({
          type,
          source,
          target,
          order,
        })),
      },
      null,
      2,
    ),
  }
}

export type Publication = Awaited<ReturnType<typeof compile>>

export async function starter(draft: Draft, result: Publication) {
  const { zipSync, strToU8 } = await import("fflate")
  const pkg = {
    name: "docs-playground",
    private: true,
    type: "module",
    scripts: { dev: "docs dev", build: "docs build", check: "docs check" },
    dependencies: {
      "@docs-sdk-dev/site": "0.8.1",
      "@docs-sdk-dev/cli": "0.8.1",
      "@docs-sdk-dev/core": "0.8.1",
      "@docs-sdk-dev/solid": "0.8.1",
      "@solidjs/web": "2.0.5",
      "solid-js": "2.0.5",
      "@solidjs/vite-plugin": "3.0.1",
      "@ui-sdk/solid": "0.1.0-beta.24",
    },
  }
  return zipSync({
    "package.json": strToU8(JSON.stringify(pkg, null, 2) + "\n"),
    "playground.json": strToU8(JSON.stringify(draft, null, 2) + "\n"),
    "README.md": strToU8(
      "# Docs SDK playground\n\nUse Node.js 22.12 or later. Run `npm install`, then `npm run dev`.\n\nEdit the original source in `content/pages` and change the framework and installation values in `content/pages/value.json`. The selected preferences are also recorded in `playground.json`. The interactive counter belongs to the playground UI.\n",
    ),
    ...Object.fromEntries(
      Object.entries(result.files).map(([path, body]) => [path, strToU8(body)]),
    ),
  })
}
