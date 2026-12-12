import { defineMetadata } from "@docs-sdk-dev/core"
import { projectSchema } from "../_parts/project-schema.js"

export default defineMetadata({
  jsonLd: projectSchema("zh-CN"),
  title: { absolute: "Docs SDK | 面向开发者和 AI Agent 的文档框架" },
})
