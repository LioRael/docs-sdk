import { Landing } from "../_parts/landing"

export const meta = {
  title: "Docs SDK",
  description: "用 Markdown 撰写文档，发布独立站点、嵌入应用，或分发可移植的文档。",
  scope: "site",
  id: "landing",
  route: "/",
  navigation: { hidden: true },
}

export const layout = false
export const projection = {
  markdown: [
    "用 Markdown 写作，随处发布。",
    "[阅读快速入门](/zh-CN/get-started/quick-start/)，或了解 [Docs Site](/zh-CN/site/development/)、[Docs Framework](/zh-CN/framework/overview/) 和 [Docs SDK](/zh-CN/sdk/overview/)。",
    "[打开快速入门的 Markdown](/content/zh-CN/get-started/quick-start/index.md)。",
  ].join("\n\n"),
}

export default function Index() {
  return <Landing language="zh-CN" />
}
