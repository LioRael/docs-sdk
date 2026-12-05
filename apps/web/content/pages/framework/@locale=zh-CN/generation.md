---
description: "为 OpenAPI 或 TypeScript 选择生成器，并用模板为记录复用结构。"
---

# 生成参考文档

OpenAPI 预设根据服务描述生成操作页面。TypeScript 预设从项目源码或已安装包读取公开声明。

对于 HTTP 服务，把带版本的 OpenAPI 规范与项目一起保存。为每个操作设置稳定的 `operationId` 和摘要。从 `content/extensions/http.extension.ts` 默认导出预设。

```ts
import { apiReferencePreset } from "@docs-sdk-dev/openapi"

export default apiReferencePreset("content/api/openapi.yaml", { scope: "api" })
```

生成的页面说明操作、参数和响应，并记录事实在源文件中的位置。修改一个 schema 可能影响多个操作，发布前运行 `docs impact` 检查哪些参考依赖它。

服务器 URL 为绝对 HTTP 或 HTTPS 地址的操作，在默认 Site、React、Next.js 宿主中会带 **Try it** 面板。面板在操作页面加载并由读者浏览器发送请求，API 服务需要允许来自文档源站的请求。凭据只保留在当前页面的面板中。在 `apiReference` 设置 `tryIt: false` 可隐藏面板。

参阅[备份 API 示例](/zh-CN/framework/api-reference-example/)，查看如何把捕获规范中的一个操作发布到本手册的参考文档中。

## 为 TypeScript 库编写参考 [#document-a-typescript-library]

要为导出的声明生成文档时，使用 `sdkReference`。要为已安装的软件包生成文档，可添加 `content/extensions/api.extension.ts` 等扩展。

```ts
import { sdkReference } from "@docs-sdk-dev/typescript"

export default sdkReference({
  scope: "api",
  modules: {
    "@docs-sdk-dev/reader": { title: "Reader", exports: ["createReader", "openDocs"] },
    "@docs-sdk-dev/site/config": { id: "site-config", title: "Site", exports: ["defineConfig"] },
  },
})
```

每个入口生成一篇页面，包含声明及可追溯的符号事实。`modules: ["@docs-sdk-dev/reader"]` 会纳入该入口的所有导出。显式指定 `id` 可以在修改入口后保持页面和符号标识稳定。找不到入口或选定导出时构建会失败。用 `sdkReference({ entry: "src/index.ts" })` 可以为自有源码的每个导出生成一篇页面。要记录组件属性，则用 `componentLibrary`。参阅[生成的 API 参考](/zh-CN/reference/api/)。

要根据已安装的 Docs SDK CLI 发布命令表，在扩展资源中默认导出 `cliReference()`。该预设读取与 CLI 相同的注册表，收录实用命令、接受的参数形式和操作摘要。参阅[生成的命令目录](/zh-CN/reference/cli/commands/)。

在 `modules` 用法中设置 `includeMembers: true`，可在声明下列出解析后的公开成员。默认参考保留编译输出的签名。成员列表保留重载顺序，并标出可选属性及已注明的默认值。

## 为重复页面定义结构 [#give-repeated-pages-a-structure]

模板为各节命名，并按记录构建内容。例如，版本历史的两个章节可以分别描述改动和迁移步骤。显示名称可以改动，章节 ID 应保持稳定。可扩展模板以复用其中的章节，并补充项目专用的说明。生成页面的手写版本可以自行维护说明，同时保留底层已提取的事实。

需要从输入派生并核对另一份产物时，可使用生成资源。在生成候选产物前，检查方案、输入修订版和声明的输出。普通页面及已有文档的集合可以直接发布。

在 `content/releases/release.template.ts` 中声明共享章节。章节的键成为稳定 ID。字符串形式对应 Markdown，函数形式可以读取有类型的条目数据。章节对象还可以增加标题、必填内容等元数据。

```ts
import { defineTemplate } from "@docs-sdk-dev/core/authoring"

export default defineTemplate<{ changes: string }>({
  sections: {
    changes: {
      title: "Changes",
      content: ({ data }) => data.changes,
    },
    upgrade: {
      title: "How to upgrade",
      content: "Build and test your site before deploying.",
    },
  },
})
```

在页面 frontmatter 中设置 `template: release` 和 `data: { changes: "Added a search filter." }`。SDK 根据文件名推导模板 ID 与来源路径。若重命名后仍要保留 ID，请显式声明。页面如果包含正文，默认显示在生成章节之前。可以声明 `body` 章节或设置页面的 `sectionOrder` 来调整位置。

用 `content.tabs({ bind: key, items })` 将面板绑定到可选值有限的字符串上下文键。该键必须已注册，并授予 Tabs 读写权限。面板回调可以用 `context.get(otherKey)` 读取其他获授权的键。键名简写和显式的 `value.bind(value.context(key))` 都使用相同的绑定与权限检查。

## 就近维护版本数据

将 `release.data.json` 放在 `release.template.ts` 旁，将完整的法语数据放在 `@locale=fr/release.data.json`。路径可以组合多个维度，例如 `@locale=fr/@platform=web/`。编译器选取最具体的匹配文件，找不到匹配版本时使用无维度限定的文件。模板的 schema 会校验选中的数据以及页面显式提供的顶层字段。

生成参考的预设接受 `messages` 路径。TypeScript 描述按稳定符号 ID 翻译，CLI 摘要按操作 ID 翻译，OpenAPI 描述按操作和 Schema 的稳定字段翻译。接口结构仍以原始 OpenAPI Schema 为准。
