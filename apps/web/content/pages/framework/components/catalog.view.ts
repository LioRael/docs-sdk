import { query } from "@docs-sdk-dev/core/authoring"
import { componentCatalog } from "@docs-sdk-dev/typescript/component-docs"

const scope = "framework/components"

export default componentCatalog(scope, {
  id: "component-catalog",
  from: query.documents({
    scope,
    recursive: true,
    descendantsOnly: true,
    groupLabels: { examples: { en: "Interactive examples", "zh-CN": "交互示例" } },
  }),
  route: "/framework/components/catalog/",
})
