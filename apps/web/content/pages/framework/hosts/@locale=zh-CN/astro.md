---
dimensions: { locale: zh-CN }
description: 在 Astro 中编译 Docs SDK publication，并使用 Astro 路由和按需激活。
---

# Astro 集成

在已有的 Astro 应用中使用 `docsAstro()`，将 Docs SDK 项目编译为公开 Web publication，继续由 Astro 管理路由、布局和部署。通过其他宿主共用的 Reader 和 Framework API 读取结果，原有的文档、资源和维度仍在原项目中维护。

## 配置集成

使用 Node.js 22.23.4 或以上，以及 Astro 7.4.14 起的 Astro 7 版本。安装与其他 Docs SDK 包同一发行版本的 `@docs-sdk-dev/astro`，并查询安装包的 Vite peer 版本。如果 registry 尚未提供此包，可使用同一次源码构建生成的 tarball。

```js
import { defineConfig } from "astro/config"
import { docsAstro } from "@docs-sdk-dev/astro"

export default defineConfig({
  integrations: [docsAstro({ root: "./docs", typegen: true })],
})
```

当 `content/` 和 `docs.config.ts` 位于 Astro 项目根目录时，可省略 `root`。部署到路径前缀时，请对齐 Astro 的 `base` 和 Docs SDK 的 `site.url` 路径。

```ts
/// <reference types="@docs-sdk-dev/astro/client" />
import source from "virtual:docs/publication"
import { createCompiledPublication } from "@docs-sdk-dev/web/compiled-publication"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"

const publication = createCompiledPublication(source)
export const docs = createDocsRuntime({ reader: publication })
```

在 Astro 的 `getStaticPaths()` 中使用 publication manifest 的路由。请求时渲染可通过部署适配器，在 Astro 路由中用 `Astro.params` 解析文档。内容、导航、目录和元数据都可以使用同一个解析结果。Astro endpoint 也能通过该文档读取和返回 Markdown。

## 运行示例

[Astro 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/astro) 用 React Framework 在服务器渲染文档，并通过 Astro 的框架集成分别激活 React、Solid 2、Vue 和 Svelte 计数器。

```sh
bun install --frozen-lockfile
bun run build:packages
cd examples/astro
bun run dev
```

打开[交互示例](http://localhost:4321/handbook/guide/interactive/)。安装指南页面无需加载脚本，相应的 Markdown 位于 `/handbook/markdown/guide/install.txt`。

执行 `bun run build` 后用 `bun run preview` 预览静态结果。执行 `DOCS_ASTRO_OUTPUT=server bun run build` 后用 `node dist/server/entry.mjs` 启动独立 Node 适配器。

## 交付范围

静态和服务器构建均编译公开内容。使用 Astro 的 `client:*` 指令激活独立的交互组件。项目使用 Docs SDK 组件声明时，可从 [Vite publication 模块](/framework/vite/#add-docs-to-a-vite-application) 取得加载器，并在 Astro 宿主配置对应的编译器和激活逻辑。带 Docs SDK 请求级权限规则的项目请用 [Next.js 或 Site](/framework/hosts/) 交付。
