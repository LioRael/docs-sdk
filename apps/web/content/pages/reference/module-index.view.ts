import { defineDocumentView, query, type DocumentQueryRow } from "@docs-sdk-dev/core/authoring"

export default defineDocumentView({
  id: "module-index",
  scope: "reference/api",
  route: "/reference/api/module-index/",
  from: query.documents({ scope: "reference/api", collection: "reference/api" }),
  title: { en: "Public module index", "zh-CN": "公开模块索引" },
  description: {
    en: "Find a declaration by its exact package and import path.",
    "zh-CN": "按确切的软件包和导入路径查找声明。",
  },
  introduction: {
    en: "These declarations describe the source distribution used to build this manual. Check [release compatibility](/reference/compatibility/) before using an import in an npm installation.",
    "zh-CN":
      "这些声明对应构建本手册的源码发行版。将这里的导入路径用于 npm 安装前，请先核对[发布版本兼容性](/zh-CN/reference/compatibility/)。",
  },
  label: ({ meta }: DocumentQueryRow) => String(meta.moduleSpecifier),
  table: { heading: { en: "Import path", "zh-CN": "导入路径" }, code: true },
})
