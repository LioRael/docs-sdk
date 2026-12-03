import { sdkReference } from "@docs-sdk-dev/typescript"
import descriptions from "./api-comments.zh-CN.json" with { type: "json" }
import { apiModules } from "./api-modules.js"

export default sdkReference({
  scope: "reference/api",
  symbolScope: "reference",
  modules: apiModules,
  locale: "en",
  localizations: {
    "zh-CN": {
      exportsTitle: "导出",
      introduction: "从 `{specifier}` 导入。",
      moduleDescription: "`{specifier}` 提供的公开声明，包括 {exports}。",
      descriptions,
      titles: {
        "@docs-sdk-dev/core/authoring": "来源与编写",
        "@docs-sdk-dev/core/context": "上下文与绑定",
        "@docs-sdk-dev/core/extensions": "扩展",
        "@docs-sdk-dev/core/metadata": "元数据解析",
        "@docs-sdk-dev/linker": "依赖解析",
        "@docs-sdk-dev/next/server": "Next.js App Router",
        "@docs-sdk-dev/openapi": "OpenAPI 参考",
        "@docs-sdk-dev/react/content": "React 内容渲染",
        "@docs-sdk-dev/react/content/client": "React 交互内容",
        "@docs-sdk-dev/react/dimension-picker": "React 维度",
        "@docs-sdk-dev/react/document": "React 服务端文档部件",
        "@docs-sdk-dev/react/document/client": "React 绑定文档部件",
        "@docs-sdk-dev/react/feedback": "React 反馈",
        "@docs-sdk-dev/react/navigation": "React 导航",
        "@docs-sdk-dev/react/outline": "React 目录",
        "@docs-sdk-dev/react/reading": "React 阅读",
        "@docs-sdk-dev/react/search": "React 搜索",
        "@docs-sdk-dev/react/theme": "React 主题",
        "@docs-sdk-dev/reader": "可移植 Reader",
        "@docs-sdk-dev/reader/node": "已安装的文档",
        "@docs-sdk-dev/site/config": "Site 配置",
        "@docs-sdk-dev/solid": "Solid 运行时",
        "@docs-sdk-dev/solid/document": "Solid 文档部件",
        "@docs-sdk-dev/solid/outline": "Solid 目录",
        "@docs-sdk-dev/typescript": "TypeScript 参考",
        "@docs-sdk-dev/web/persistence": "Web 持久化适配器",
      },
    },
  },
})
