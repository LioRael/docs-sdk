---
dimensions: { locale: zh-CN }
availability: { framework: react, integration: next }
description: 在 Next.js 中运行 Docs Framework 示例，体验 App Router、Server Component 和 Server Action。
---

# Next.js 原生预览

## 运行预览

此示例需要运行 Next.js App Router 宿主。从仓库根目录构建工作区，再启动示例。

```sh
bun install --frozen-lockfile
bun run build:packages
cd examples/next
bun run build
bun run start
```

打开[原生文档示例](http://localhost:3000/guide/native-author/)。初始 HTML 已包含文档标题和可移植正文。选择一篇已发布的指南并提交表单。Next.js 发出 Server Action 请求，操作在服务端读取 Docs SDK 发布物，返回所选指南的标题。独立的计数器在浏览器中更新。

## 源码与运行环境

[Server Component](https://github.com/LioRael/docs-sdk/blob/main/examples/next/content/pages/guide/native-author.tsx)声明可移植正文并通过 Framework 渲染。[Client Component](https://github.com/LioRael/docs-sdk/blob/main/examples/next/content/pages/guide/_components/author-counter.tsx)管理计数器和表单状态。[Server Action](https://github.com/LioRael/docs-sdk/blob/main/examples/next/content/pages/guide/_components/author-action.ts)从 App Router 所使用的同一份公开发布物中解析所选指南。应用其他功能和部署方法见[示例 README](https://github.com/LioRael/docs-sdk/tree/main/examples/next)。

选择 Next.js 时，普通客户端组件预览使用相应的 React 模块。本页的 App Router 预览在独立的 Next.js 应用中运行。
