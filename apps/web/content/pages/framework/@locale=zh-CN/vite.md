---
dimensions: { locale: zh-CN }
description: 为 Docs Site 或已有的 Solid、React 应用选择 Vite 集成方式。
order: 72
---

# Vite 集成

Docs Site 从 `content/` 构建文档项目。只含 Markdown 和包清单的项目可以直接运行 `docs dev` 或 `docs build`。Site 负责配置用于浏览器代码、服务端渲染、原生页面和样式的 Vite 构建。附近的 `vite.config.ts` 仍属于对应的应用。

## 定制 Docs Site 构建

在 `docs.config.ts` 中配置 `site.vite`。可选项包括插件、`resolve.alias`、`css`、`define`、`optimizeDeps` 和开发 HTTP 代理。Site 会验证由它管理的入口、环境、清单和输出配置。

```ts
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  site: {
    vite: {
      plugins: [
        {
          name: "docs-channel",
          config: () => ({
            define: { __DOCS_CHANNEL__: JSON.stringify(process.env.DOCS_CHANNEL ?? "dev") },
          }),
        },
      ],
    },
  },
})
```

配置函数可接收 `command`、`mode` 和 `target`。`command` 在发布时为 `build`，在 `docs dev` 时为 `serve`。两种命令都构建生产模式的资源。`target` 为 `server`、`client` 或 `native`。原生页面需要在浏览器中激活时，Site 才执行 `native` 构建。

项目中的插件源码和配置属于快照输入。如果项目使用 `docs.inputs.json`，请登记标准目录之外的配置依赖。启用 `site.vite` 后，Site 会报告 Web 构建缓存已停用。受信任的插件能读取快照之外的文件。如果改动发生在监视范围外，请重新构建或重启开发服务。

本地联调可配置 `server: { proxy: { "/api": "http://127.0.0.1:3000" } }`。代理在 `docs dev` 时生效，请为上游 API 保留该路径前缀。使用请求级授权的 Site 通过宿主端点处理登录和 API 访问。

## 在已有的 Vite 应用里加入文档

使用与宿主适配器同一版本的 `@docs-sdk-dev/vite` 作为开发依赖。如果 npm 没有所需版本，从同一个[源码发行包](/zh-CN/framework/hosts/)安装对应的 tarball。保留宿主的框架编译器，将 `docsPlugin` 加到既有配置。下面以 Solid 应用为例。

<ContextContent>
<When framework="solid">

```ts
import solid from "@solidjs/vite-plugin"
import { docsPlugin } from "@docs-sdk-dev/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [solid(), docsPlugin({ root: "./docs" })],
})
```

</When>
<When framework="react" integration="react">

保留应用现有的 React 插件（例如 `@vitejs/plugin-react`），把 Docs 插件加入已有的 `plugins` 列表。

```ts
import { docsPlugin } from "@docs-sdk-dev/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [
    // 保留现有的 React 插件和其他插件。
    docsPlugin({ root: "./docs" }),
  ],
})
```

</When>
<When framework="react" integration="next">

App Router 管理 Next.js 构建。按[宿主接入](/zh-CN/framework/hosts/)的步骤准备发布物。

</When>
</ContextContent>

插件使用 Node Producer 编译 `docs/content/` 和自动发现的资源。输入变化后，插件重新编译发布物，并通过 Vite HMR 更新对应的虚拟模块。宿主可以用 `import.meta.hot.accept` 接收模块更新并就地刷新文档视图。宿主保有路由、HTML、编译器和输出配置。插件将文档的公开资源写入宿主产物，并报告文件冲突。

在应用已有的 Vite 声明文件里加入类型引用。

```ts
/// <reference types="@docs-sdk-dev/vite/client" />
```

| 导入路径                   | 内容                                                        |
| -------------------------- | ----------------------------------------------------------- |
| `virtual:docs/manifest`    | 绑定发布修订版的 Reader 清单和文档索引。                    |
| `virtual:docs/publication` | 编译后的公开 Web 发布物，包含文档、搜索、上下文和语义数据。 |
| `virtual:docs/modules`     | 按需加载的组件岛、示例、示例源码和原生 View。               |

文档目录或链接列表可以只使用清单。需要完整正文时，再加载发布物并交给 Framework 的编译发布物入口。宿主支持交互组件时，可以把组件岛注册表接入渲染后的文档实例。对应框架由宿主安装和编译。Vite 构建或开发刷新成功后，可以从 `docs/.docs-sdk/project.d.ts` 导入项目 ID 和编写类型。设为 `typegen: false` 可跳过写入。

面向浏览器的发布物使用公开内容。受请求级策略控制的文档需要由 Next 或启用请求级授权的 Site 等服务端宿主准备私有发布物。已拥有编译发布物的应用可以直接使用 Reader 或 Framework，也可以采用其他构建工具。
