---
description: "用来源读取已有记录，再将记录放进集合或筛选后的视图。"
---

# 将已有内容纳入发布物

Site 会自动发现 `content/pages` 下的 Markdown。也可以用 Core 编写 API 收集其他目录里的文件。

如果团队已经用 Markdown 编写手册，可以继续在原处维护。新建 `content/collections/handbook.collection.ts`，声明一个从项目快照中发现这些文件的集合。

```ts title="content/collections/handbook.collection.ts"
import { defineCollection, files } from "@docs-sdk-dev/core/authoring"

export default defineCollection({
  from: files("handbook/**/*.md", { exclude: ["handbook/drafts/**"] }),
})
```

集合的 ID 和作用域取自 `handbook.collection.ts`。每个匹配文件都提供一份文档，其标题、正文和 frontmatter 足以发布。集合定义哪些记录属于同组。视图则可以为不同读者筛选、排序和分组，同时保留记录的源标识。

## 筛选已经发现的集合 [#filter-a-discovered-collection]

在视图中直接导入集合。将示例保存为 `content/views/featured.view.ts`。导入的来源定义可用的筛选和排序字段。

```ts title="content/views/featured.view.ts"
import { defineView } from "@docs-sdk-dev/core/authoring"
import handbook from "../collections/handbook.collection.js"

export default defineView({
  from: handbook,
  where: { title: "Start" },
  route: "/featured/",
})
```

两个模块均可省略显式 ID。为方便维护，也可以把相关文件放在同一个功能目录。例如，`content/handbook/featured.view.ts` 的限定 ID 是 `handbook/featured`。若未自定义路由，该视图将发布在 `/views/handbook/featured/`。需要在移动资源后保留 ID，或编程式宿主无法从路径推导 ID 时，可以显式指定。扩展或编程式配置导入已发现的定义时，仍使用同一个资源。

## 列出项目已有文档

把查询视图放在它列出的文档旁。 `query.documents` 查询已编译的文档，`files` 用来引入另一处维护的源文件。视图可以读取公开版本的标题、描述、元数据和规范路由。公开查询会排除匿名读者无权打开的文档。

```ts title="content/guide/catalog.view.ts"
import { defineView, query } from "@docs-sdk-dev/core/authoring"

export default defineView({
  from: query.documents({ scope: "guide", recursive: true }),
  title: "指南目录",
  sortBy: "title",
  groupBy: "group",
  route: "/guide/catalog/",
})
```

## 选择适配器 [#choose-an-adapter]

TypeScript 适配器可发现库入口的导出，OpenAPI 适配器可读取服务描述。两者都能根据交付给使用者的同一构建产物生成文档。对于 Notion 等外部内容，请在生产端建立连接，限制允许发布的记录，并提供可复现的构建输入。凭据留在构建环境中。可以在 `.connection.ts` 中导出 `defineConnection({ ... })`，由不同的来源模块导入共享类型化连接配置。连接声明可为适配器携带选项，I/O 在适配器运行时发生。

如果现有适配器无法读取某种格式，请使用 `defineSource`。列出记录的成本低于读取记录时，可将发现和提取拆开。返回不受标题变化影响的稳定 ID，追踪每条记录依赖的文件和修订版，以便变更时让对应页面失效。捕获上下文及集合选项见[编写 API 声明](/zh-CN/reference/api/core-authoring/)。

## 固定已安装包中的来源 [#pin-a-source-from-an-installed-package]

来源实现由注册表包提供时，从包的公开入口导入。用 `docs add source <name> --package <package> --mode package` 检查绑定。使用 `--apply <review>` 应用复核摘要，再将 `content/.docs-sdk-registry/` 下的绑定和包管理器锁文件一起提交。构建会检查已安装入口是否符合记录的来源。

升级包后，用 `docs upgrade source <name> --package <package> --mode package` 核对来源和依赖变化，再应用新的摘要。希望在项目内编辑资源时，可以改用复制模式。
