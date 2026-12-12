import { defineDimensions } from "@docs-sdk-dev/reader"

export const sources = ["markdown", "json", "template"] as const
const dimensions = defineDimensions({
  framework: { kind: "preference", values: ["solid", "react"], default: "solid" },
  packageManager: { kind: "preference", values: ["npm", "pnpm", "yarn", "bun"], default: "npm" },
})
export const frameworks = dimensions.framework.values
export const managers = dimensions.packageManager.values
export const views = ["preview", "agent", "semantic"] as const
export type Language = "en" | "zh-CN"
export type Source = (typeof sources)[number]
export type Framework = (typeof frameworks)[number]
export type Manager = (typeof managers)[number]
export type View = (typeof views)[number]
export type Draft = { source: Source; text: string; framework: Framework; packageManager: Manager }
export const maxInput = 12000
export const names = { solid: "Solid", react: "React" }

export function examples(language: Language): Record<Source, string> {
  const zh = language === "zh-CN"
  return {
    markdown: zh
      ? "# 计数器\n\n用 **{{framework}}** 实现一个计数器。\n\n## 安装依赖\n\n{{install}}\n\n## 更新状态\n\n每按一次按钮，{{state}} 就让计数加一。"
      : "# Counter\n\nBuild a counter in **{{framework}}**.\n\n## Install the package\n\n{{install}}\n\n## Update the count\n\nIncrement the count on each click with {{state}}.",
    json: JSON.stringify(
      {
        kind: "document",
        schemaVersion: 1,
        title: zh ? "更新状态" : "Update the count",
        blocks: [
          {
            type: "paragraph",
            children: [
              {
                type: "text",
                value: zh
                  ? "在 {{framework}} 中使用 {{state}}。"
                  : "Manage state in {{framework}} with {{state}}.",
              },
            ],
          },
          { type: "codeBlock", language: "sh", value: "npm run dev" },
        ],
      },
      null,
      2,
    ),
    template: zh
      ? "## 用途\n\n{{data.purpose}}\n\n## 在 {{framework}} 中安装\n\n{{install}}"
      : "## When to use it\n\n{{data.purpose}}\n\n## Install for {{framework}}\n\n{{install}}",
  }
}

function select<T extends string>(items: readonly T[], value: unknown) {
  return items.find((item) => item === value)
}

export function readDraft(url: URL, initial: Record<Source, string>): Draft & { view: View } {
  const shared = url.hash.startsWith("#draft=")
  if (shared && url.hash.length > maxInput * 12 + 512) throw Error("Oversized draft")
  const query = shared ? new URLSearchParams(url.hash.slice(1)) : url.searchParams
  const source = select(sources, query.get("source")) ?? "markdown"
  const text = shared && query.get("draft") !== null ? query.get("draft")! : initial[source]
  if (text.length > maxInput) throw Error("Oversized draft")
  return {
    source,
    text,
    framework:
      select(frameworks, query.get("framework") ?? query.get("ctx.framework")) ??
      dimensions.framework.default,
    packageManager: select(managers, query.get("pm")) ?? dimensions.packageManager.default,
    view: select(views, query.get("view")) ?? "preview",
  }
}

export function draftURL(url: URL, draft: Draft, view: View) {
  const share = new URL(url.pathname, url.origin)
  share.hash = new URLSearchParams({
    draft: draft.text,
    source: draft.source,
    framework: draft.framework,
    pm: draft.packageManager,
    view,
  }).toString()
  return share.href
}
