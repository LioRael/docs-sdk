import { defineDocumentView, query } from "@docs-sdk-dev/core/authoring"

export default defineDocumentView({
  id: "component-catalog",
  title: { en: "Component catalog", "zh-CN": "组件目录" },
  from: query.documents({
    scope: "framework/components",
    recursive: true,
    descendantsOnly: true,
    groupLabels: { examples: { en: "Interactive examples", "zh-CN": "交互示例" } },
  }),
  groupBy: "group",
  sortBy: "title",
  route: "/framework/components/catalog/",
  label: ({ title, description }) => (description ? title + " — " + description : title),
})
