import { Landing } from "../_parts/landing"
import { landingProjection } from "../_parts/landing-content"

export const meta = {
  title: "Docs SDK",
  description: "文档只写一次，用模板复用内容，并按读者选择的框架或产品呈现。",
  scope: "site",
  id: "landing",
  route: "/",
  navigation: { hidden: true },
}

export const layout = false
export const projection = landingProjection("zh-CN")

export default function Index() {
  return <Landing language="zh-CN" />
}
