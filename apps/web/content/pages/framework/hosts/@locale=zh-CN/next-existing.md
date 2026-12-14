---
description: "在已有 Next.js App Router 项目中，让应用自己的路由加载已编译的 Docs SDK 文档发布物。"
---

# 向现有 Next.js App Router 添加文档

在已有 Next.js App Router 项目中接入文档时，保留应用的布局和路由。在服务端模块里用 `@docs-sdk-dev/next/server` 的 `createDocs` 和 `publicPublication` 加载已编译的文档发布物，再从应用自己的路由导入该模块。

```ts
import { createDocs, publicPublication } from "@docs-sdk-dev/next/server"

export const docs = createDocs({
  publicPublication: publicPublication(".docs-sdk/web-publication.json"),
})
```

将路径替换成实际的公开发布物文件。文件应放在 `public/` 之外，并随应用部署。只读取发布物的应用在运行时不需要 CLI。

在服务端路由调用 `docs.getPage(slug)`，其中 `slug` 是路由参数里的路径段数组。找不到页面时调用 `notFound()`，否则把返回值传给 `@docs-sdk-dev/react/server` 的 `DocsPage`，保留编译后的 Context。用 `docs.generateStaticParams()` 生成静态指南参数，用 `docs.getMetadata(slug)` 获取标题和规范元数据。如果使用默认样式，在根布局导入 `@docs-sdk-dev/next/styles.css`。

路由接口见[服务端 API](/zh-CN/reference/api/next-server/)。若要从空项目开始，请看[入门项目指南](/zh-CN/framework/hosts/starter/)。
