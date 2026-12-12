---
dimensions: { locale: zh-CN }
description: 把文档接入已有的 Astro 网站，保留应用的路由和布局，按需激活交互组件。
---

# Astro 集成

在已有的 Astro 应用中使用 `docsAstro()`，将 Docs SDK 项目编译为公开的 Web 发布物，继续由 Astro 管理路由、布局和部署。通过其他宿主共用的 Reader 和 Framework API 读取结果，原有的文档、资源和维度仍在原项目中维护。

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

## 按请求提供受保护文档

将 Astro 的 `output` 设置为 `"server"`，配置部署适配器，并向 `docsAstro()` 传入 `privateOutput: ".docs-sdk/private.json"`。该路径相对于 Docs 项目。将生成文件部署在应用的服务端目录。虚拟发布、静态路由参数和浏览器组件注册表只包含公开内容。

在 Astro 路由中，从 `@docs-sdk-dev/astro/server` 导入 `openAstroDocsRequest`。传入当前请求、服务端文件路径、构建时使用的 `defineAccess` 定义和公开发布的 `buildRevision`。通过返回的 `reader` 和 `runtime` 读取已授权的文档、Markdown 或搜索结果。成功与拒绝的响应都调用 `session.applyHeaders(headers)`。如果部署在路径前缀下，请使用发布中记录的路由解析文档。

在服务端路由中，将 `Astro.request` 和 `Astro.response.headers` 传给下面的函数。

```ts
import type { AccessDefinition } from "@docs-sdk-dev/core/access"
import { openAstroDocsRequest } from "@docs-sdk-dev/astro/server"
import source from "virtual:docs/publication"

export async function resolveDocsRequest(
  request: Request,
  headers: Headers,
  file: string,
  access: AccessDefinition,
  route: string,
) {
  const session = await openAstroDocsRequest(request, {
    file,
    access,
    publicRevision: source.manifest.buildRevision,
  })
  session.applyHeaders(headers)
  const entry = session.reader.manifest.documents.find((item) => item.route === route)
  return entry && session.runtime.resolvePage({ identity: entry.identity, match: "exact" })
}
```

受保护路由按请求渲染，传给 React 页面时设置 `private: true`。宿主会直接提供 `public/` 中的文件。把限制访问的资源放在 `protected-assets/`，通过执行授权检查的端点提供。

## 激活组件

可以用 Astro 的 `client:*` 指令激活单个交互组件。使用 Docs SDK 组件声明时，[Vite 发布模块约定](/zh-CN/framework/vite/)会单独提供加载器，由宿主选择相应的编译器和激活时机。

Astro 示例为同一篇文档提供 Markdown 和 Agent JSON，例如 `/handbook/markdown/guide/install.txt` 和 `/handbook/agent/guide/install.json`。服务端端点接受 `section` 参数。公开原生页面与布局可以从 `virtual:docs/modules` 在服务端加载。示例从完成授权的 Runtime 读取受限页面和 Agent 数据，并使用受限视图的可移植投影。
