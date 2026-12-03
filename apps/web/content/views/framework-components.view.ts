import { defineView } from "@docs-sdk-dev/core/authoring"
import components from "../collections/framework-components.collection.js"

export default defineView({
  id: "component-catalog",
  title: { en: "Component catalog", "zh-CN": "组件目录" },
  from: components,
  groupBy: "group",
  route: "/framework/components/catalog/",
  link({ value }) {
    return { href: value.route, title: value.title + " — " + value.description }
  },
})
