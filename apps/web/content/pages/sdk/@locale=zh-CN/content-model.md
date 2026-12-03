---
translatedFrom: "2ebca3072b93f224c8bdcca7ab40cfb5e2c147fcee61595c8075de16919993d4"
description: "构建结构化内容块，解析 Markdown 或 MDX，并检查各投影目标的内容损失。"
---

# 构建和投影结构化内容

由数据生成或程序组装章节时，可以用 `content` 构建内容块和内容树。文档标识与元数据仍归所属文档管理。输入是手写正文时，使用 Markdown 解析器。

```ts
import { content } from "@docs-sdk-dev/core/content"

export const meta = { title: "Backup retention" }

export default content.group([
  content.heading("Daily backups"),
  content.paragraph("Keep the last seven daily backups."),
  content.code("retention_days=7", "text"),
])
```

把文件保存为 `content/pages/operations/retention.ts`，即可发布 `operations/retention` 文档。JSON 格式和受支持的 MDX 结构见[内容语法](/zh-CN/reference/syntax/)。也可以在模板章节使用结构化内容，或按[语义内容编写指南](/zh-CN/site/authoring/#在视图中渲染语义内容)将它与既有 Markdown 组合。

## 投影内容并检查损失 [#project-and-review-losses]

根据使用方的需要选择目标输出。Markdown 适合读者、终端客户端和 Agent。语义输出携带实体、关系和源证据。搜索输出为生成的章节建立索引。需要呈现页面交互时，使用原生 Web 渲染器。

新增自定义块时，同时注册它的 schema、版本及各目标的投影。对照检查纯 Markdown 和 HTML 渲染结果。警告级的损失表明目标遗漏了信息。信息级的损失用于记录有意简化。可用 `projection-complete` [契约](/zh-CN/sdk/contracts/)在验证时报告警告。

调整具名章节或公开实体的显示名称时，保持 ID 稳定。通过[语义引用](/zh-CN/sdk/identity/)使用标识，并在同一文档有多个版本时检查解析结果。
