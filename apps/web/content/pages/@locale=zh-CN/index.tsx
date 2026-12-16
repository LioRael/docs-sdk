import { Landing } from "../_parts/landing"

export const meta = {
  title: "Docs SDK",
  description: "文档只写一次，用模板复用内容，并按读者选择的框架或产品呈现。",
  scope: "site",
  id: "landing",
  route: "/",
  navigation: { hidden: true },
}

export const layout = false
export const projection = {
  markdown: [
    "一次编写。随场景而变。",
    "[阅读快速入门](/zh-CN/get-started/quick-start/)，或了解 [Docs Site](/zh-CN/site/development/)、[Docs Framework](/zh-CN/framework/overview/) 和 [Docs SDK](/zh-CN/sdk/overview/)。",
    "[Docs SDK 文档 API](/zh-CN/developers/) · [Docs SDK CLI](/zh-CN/reference/cli/) · [Docs SDK MCP 服务](/zh-CN/mcp/) · [GitHub 维护者](https://github.com/LioRael)",
    "[打开快速入门的 Markdown](/content/zh-CN/get-started/quick-start/index.md)。",
  ].join("\n\n"),
}

export default function Index() {
  return <Landing language="zh-CN" />
}
