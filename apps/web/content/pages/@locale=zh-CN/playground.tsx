import { Playground } from "../_parts/playground"

export const meta = {
  title: "在线演练",
  description: "编辑 Markdown、JSON 或共享模板，查看页面预览、可移植的 Markdown 和语义关系。",
  scope: "site",
  id: "playground",
  route: "/playground/",
}
export const layout = false
export const interactive = true
export const projection = {
  markdown: [
    "在浏览器里打开[在线演练](/zh-CN/playground/)，选择 Markdown、JSON 或模板并修改源内容。共享模板会同时生成两篇指南。",
    "切换 Solid 和 React，或选择本地 package.json，识别框架和包管理器。分享链接只保留识别出的选项。",
    "预览展示渲染结果，Agent 展示编译后的 Markdown，语义视图列出文档 ID 和关系。分享链接会包含当前草稿。下载示例项目后即可在本地运行。",
    "[创建网站](/zh-CN/get-started/installation/) · [组合模板](/zh-CN/sdk/composition/)",
  ].join("\n\n"),
}

export default function Index() {
  return <Playground language="zh-CN" />
}
