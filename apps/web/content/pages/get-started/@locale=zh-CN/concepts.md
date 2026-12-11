---
description: "了解文档从源文件到发布章节的过程。"
---

# 核心概念

`content/guide/install.md` 会生成一份文档，作用域为 `guide`，ID 为 `install`，默认地址是 `/guide/install/`。修改一级标题会改变页面显示的标题，文档标识保持不变。

标题把页面划分成可以直接链接的章节。一次构建会发布供浏览器使用的 HTML、供工具使用的 Markdown，以及记录各项产物位置的清单。回答与语言或软件版本有关的问题时，要读取对应的文档版本。

需要第二页时，先添加一个 Markdown 文件。当数据源提供了大量相关记录时，可以用集合组织它们。如果这些记录还要生成结构一致的章节，再添加模板。具体做法见[从记录生成文档](/zh-CN/framework/generation/)。

## 体验自适应指南

分别打开同一篇指南的 [Solid 版](/zh-CN/framework/hosts/?ctx.framework=solid)和 [React 版](/zh-CN/framework/hosts/?ctx.framework=react)。路由和文档标识保持不变，步骤和示例会随所选框架切换。

1. 把通用步骤写在条件块之外，用 [Context Content](/zh-CN/sdk/context/#select-content-with-a-reading-preference) 呈现框架专属示例。
2. 多篇指南都需要某段内容时，[复用同一份文档](/zh-CN/site/composition/)。多篇页面需要共用结构时，使用[模板](/zh-CN/framework/generation/#give-repeated-pages-a-structure)。
3. 在 Docs SDK 仓库根目录构建官网，并显式指定 Context 读取指南。这样 Agent 不依赖浏览器记住的选项。

```sh
docs build --root apps/web
docs read --root apps/web '{"scope":"framework","id":"hosts","dimensions":{"locale":"en"}}' --context '{"framework":"react","integration":"react"}'
```

将 Context 换成 `{"framework":"solid"}`，再次执行第二条命令。确认两次结果都来自同一篇指南，但包含不同框架的步骤。
