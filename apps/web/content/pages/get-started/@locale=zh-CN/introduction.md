---
description: "发布可供读者浏览、也可供应用读取的文档。"
---

# 简介

从一页 Markdown 开始。Docs SDK 会为它生成网页地址、Markdown 版本和一条发布清单记录。读者可以在浏览器中打开页面，支持工具也可以从同一份发布物中读取某个章节。

按你的需求选择要使用的层：

- **Docs Site** 负责网站的路由和布局。可以发布静态文件，也可以用支持 SSR 的版本运行站点服务器。构建手册、产品文档或开发者网站时，从这里开始。
- **Docs Framework** 让现有应用保留自己的路由和布局。适合把参考资料放到对应功能旁边。
- **Docs SDK** 让工具在没有网站的情况下读写文档。适用于离线帮助、软件包文档，以及需要给出出处的问答。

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

访问英文的[运行时与软件包兼容性](/zh-CN/reference/compatibility/)，查看 Node.js 版本要求和各版本的差异。

你可以[让编码 Agent 帮你搭建项目](/zh-CN/get-started/quick-start/)，也可以[手动安装](/zh-CN/get-started/installation/)。

[文档 API](/zh-CN/developers/) · [Agent 指南](https://docs-sdk.dev/agent-instructions.md) · [关于 Docs SDK](/zh-CN/about/)
