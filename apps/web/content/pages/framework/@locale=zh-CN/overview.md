---
translatedFrom: "7f39e697aac6f3f6fa4d614c3a61e42d52ba720fadd7677b77c14fb24e685c73"
description: "应用已管理路由、布局、会话和数据加载时，用 Framework 将文档嵌入应用。"
---

# Docs Framework 概览

如果应用已经拥有文档所在页面，就可以使用 Docs Framework。例如，客户门户可以在自己的布局里呈现帮助文章，沿用当前会话，并对同一份发布物使用 SDK 的导航、目录和搜索契约。

| 宿主               | 渲染边界                                         | 从这里开始                                                                              |
| ------------------ | ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| Solid 2            | 服务端标记和原生 Solid 控件                      | [将文档嵌入应用](/zh-CN/framework/rendering/)                                           |
| React              | 服务端文档组件和独立的交互客户端入口             | [选择 Web 宿主](/zh-CN/framework/hosts/)                                                |
| Next.js App Router | React 组件，由 Next 宿主构建发布物、路由和元数据 | [可运行的 App Router 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/next) |

文档继续通过发布物交付。由应用根据发布物解析路由和版本，渲染内容，再激活所需的导航和阅读控件。私有发布物的加载和会话判断留在服务端。

## 选择接入方式 [#choose-the-integration-level]

- 使用[现成的展示组件](/zh-CN/framework/surfaces/)呈现完整页面、侧栏、对话框或内嵌文章。
- 需要将正文放进应用自己的布局时，组合[文档与内容部件](/zh-CN/framework/content-primitives/)。
- 应用自己管理标记和状态时，可基于公开的[行为契约](/zh-CN/framework/behaviors/)构建控件。
- 只需要文件字节、章节、引用或搜索结果时，用 [Reader](/zh-CN/sdk/reader/) 打开发布物。

先核对[安装与兼容性](/zh-CN/reference/compatibility/)，确认当前版本提供的入口，然后[选择 Web 宿主](/zh-CN/framework/hosts/)。

需要按请求选择访问权限或持久化策略时，使用[应用作用域](/zh-CN/framework/application/)。已有 Vite 应用可接入 [Vite 构建插件](/zh-CN/framework/vite/)。
