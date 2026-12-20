---
description: "安装前核对运行时要求、软件包版本和框架边界。"
---

# 运行时和软件包兼容性

CLI 和 Site 构建要求 Node.js 22.12 或更高版本。Astro 适配器要求 Node.js 22.23.4 或更高版本。你可以继续使用项目现有的包管理器安装 Docs SDK。源码仓库使用 Bun 开发。下表列出 npm 0.8.1 的运行时要求，升级前请核对所用版本的 peer 依赖。

| 使用场景        | 运行时边界                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 静态 Site       | 由 Node 构建后部署到静态托管。默认使用 Solid 2。从 0.5.0 起可用 `site.renderer` 选择 React。                                     |
| Site SSR        | Node 进程通过 `docs start` 提供站点。用支持这些命令的发行版运行 `docs build --ssr`。                                             |
| Solid Framework | Web 渲染使用 `solid-js@2.0.5` 和配套的 `@solidjs/web@2.0.5`。                                                                    |
| React Framework | 使用 React 和 React DOM `^19.3.1`。应用管理路由和布局。                                                                          |
| Next.js         | 使用 Next.js `^16.4.6` 和上面列出的 React 依赖。App Router 支持静态渲染和按请求渲染。                                            |
| Astro           | 使用 Astro `^7.4.14` 和 Vite `8.4.1`。有关静态路由、按请求渲染和岛组件的说明，参见 [Astro 集成](/zh-CN/framework/hosts/astro/)。 |
| 自定义宿主      | 为可移植 Reader 提供字节访问和 SHA-256 实现。React 宿主可以读取同一发布物。                                                      |
| Node 消费端     | Reader 的 Node 子路径相对于导入模块解析已安装的文档。                                                                            |
| 编译器或提供方  | Core 处理框架无关的事实和投影。输入需要时再安装 TypeScript 或 OpenAPI 提供方。                                                   |

安装对应框架依赖后，Site 可以挂载声明的 Solid、React、Vue 或 Svelte 岛组件。页面的其余区域仍由 Site 渲染。岛组件只为局部代码接入框架，完整宿主适配器还管理更大的渲染边界。

Solid 和 React Framework 都提供 `/experience` 文档界面、`/search-dialog` 命令搜索和 `/access` 账户及访问状态。Astro 静态构建生成公开路由与产物。需要按请求授权或根据 URL 解析条件文档时，请使用服务端适配器。嵌入式帮助面板可以在宿主布局中使用原生页面的可移植投影。

## 核对已安装的发行版

本手册介绍当前的源码发行版。请将[公共模块索引](/zh-CN/reference/api/module-index/)与项目中已安装的声明对照。运行 `docs guide` 查看当前安装版本支持的命令。

源码文档与各 npm 包的发行进度可能不同。安装前按包名确认 Reader 或应用宿主是否已在当前 registry 提供，再核对对应版本的入口。在使用方工作区用随包指南和公开类型声明确认实际 API。

```sh
npm view @docs-sdk-dev/reader version
npm view '@docs-sdk-dev/core@<installed-version>' exports --json
node --input-type=module -e 'console.log(import.meta.resolve("@docs-sdk-dev/reader"))'
```

第一条命令可换成你准备使用的包。如果 registry 尚未提供该包或入口，请使用同一个源码修订版的工作区，或使用该修订版构建的整套依赖 tarball。

## 对照 npm 发行版和源码契约 [#release-behavior]

这里验证的 Core、CLI 和 Site npm 基线为 0.8.1。源码包声明 {{docsSourceVersion}}，但版本号相同并不表示 API 相同：检出的源码可能包含尚未发布的改动。下表只比较列出的用例。请从同一发行物选取全部运行时包，并核对已安装软件包的导出。

使用 npm 0.8.1 时，在复制源码参考中的示例前，请先核对安装包中的类型声明。

- `createCompiler()` 及 `project()` 所用的编译器新增了 `describe`。已发布版本没有这个方法。
- 在 0.8.1 中，用 `createSourceCache().begin().getDeclaration(key)` 读取声明，用 `saveDeclaration(key, extraction)` 保存。只有源码版支持 `loadDeclaration(persistentKey)` 和 `saveDeclaration` 的第三个参数。
- `SiteSsrInput` 新增了 `requestOnly`。使用 0.8.1 时请省略该字段。

| 任务                  | npm 0.3.0                                                  | npm 0.4.0                                           | npm 0.8.1 和源码                        |
| --------------------- | ---------------------------------------------------------- | --------------------------------------------------- | --------------------------------------- |
| 编辑 Markdown 草稿    | 使用 `@docs-sdk-dev/core/edit` 和 ContentStore。           | 同一入口支持带检查的编辑和修订冲突处理。            | 与 0.4.0 相同。                         |
| 读取发布物            | 使用已有的 Reader 入口，例如 `@docs-sdk-dev/core/reader`。 | 使用独立的 `@docs-sdk-dev/reader`。                 | 与 0.4.0 相同。                         |
| 检查已写页面          | `docs check --json` 为无效链接报告源码位置。               | 通过状态和无效链接诊断相同。                        | 与 0.4.0 相同。                         |
| 提供构建后的站点      | 托管静态产物。CLI 没有 `docs start` 命令。                 | 支持静态产物，以及通过 `docs start` 的请求时 SSR。  | 与 0.4.0 相同。                         |
| 用 Workbench 本地编辑 | 不可用。                                                   | `docs dev --workbench`。                            | 与 0.4.0 相同。                         |
| 发布 WebMCP 页面      | 不可用。                                                   | `@docs-sdk-dev/node/config` 的 `publish.webMcp()`。 | 与 0.4.0 相同。                         |
| 用 React 渲染 Site    | 不可用。                                                   | 不可用。创建工具会拒绝 `--renderer`。               | `--renderer react` 和 `site.renderer`。 |

0.5.0 包含 [Astro 适配器](/zh-CN/framework/hosts/astro/) 和 React Site 渲染器。要试用尚未发布的功能，在同一个源码检出中运行 `bun run release:pack <directory>` 构建 tarball，再从该目录安装项目用到的全部 Docs SDK 包。[待发布的 changeset](https://github.com/LioRael/docs-sdk/tree/main/.changeset)记录了尚未发布的改动。

对照验证在干净项目中安装 0.3.0、0.4.0 和 0.8.1 的 registry tarball，核对 npm 锁文件中的完整性值，并用工作区构建运行相同的用例。用例覆盖保留原始换行的 Markdown 编辑、过期写入、固定的公开版本、配置导出、开发时的 Workbench 路由、`docs start`，以及创建工具是否接受 `--renderer`。结论仅适用于这些用例。

## Workbench [#workbench]

Workbench 是需要显式启用的本地编辑器，自 0.4.0 起可用。对受信任的项目运行 `docs dev --workbench --port 4173`，打开 `http://localhost:4173/__docs/workbench`。编辑 Markdown、MDX 或受支持的模板文档，查看预览后再保存。应用时会核对源码修订。如果源文件已更新，请查看新内容并重新预览。生成页面可以根据需要通过脚手架预览创建可编辑的文档。

该路由默认关闭，只接受本机连接及同源编辑请求，客户端脚本按需加载。发布后的站点不包含 Workbench。CLI 0.3.0 没有启用该功能的选项。`@docs-sdk-dev/site/workbench-bundle` 子路径是 Site 内部使用的开发脚本入口。

## 浏览器 WebMCP [#webmcp]

`@docs-sdk-dev/node/config` 提供 `publish.webMcp()`，可启用独立的浏览器工具页面，自 0.4.0 起可用。CLI 0.3.0 的配置入口没有 `publish` 导出。这个发布目标需要 Markdown，普通文档页面不会加载它的脚本。

```ts
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/node/config"

export default defineConfig({
  publication: definePublication({ targets: [publish.web(), publish.webMcp()] }),
})
```

构建并提供站点后，打开部署路径下的 `delivery/webmcp/index.html`。支持 `document.modelContext.registerTool` 的浏览器会注册只读的 `read_documentation`。传入空对象可以列出公开文档的键和标题，传入 `{ key }` 可以读取准确匹配的 Markdown。找不到键时返回错误。工具使用公开清单，只读取同一发布物内的文件。浏览器缺少该 API 时仍可使用页面上的文档索引和完整 Markdown 链接。Agent 客户端需要连接服务时，可使用 [CLI 的 MCP 传输方式](/zh-CN/reference/cli/#integrate-with-another-tool)。

## Node 内部入口 [#internal-node-entrypoints]

Node 包为工作区包提供具名能力入口，例如 `@docs-sdk-dev/node/internal/project`。例如 Site 和 CLI 通过 `internal/project` 共用项目捕获。这些内部入口没有对外兼容承诺。接入宿主请使用公开的 Node 配置、资源或发布物入口，编译用 Core，读取产物用 Reader。独立的 Node 包从 0.4.0 起发布到 npm。

## 样式表与资源 [#stylesheets-and-assets]

React 应用使用文档组件时，从宿主样式表入口导入 `@docs-sdk-dev/react/styles.css`。在 Next.js App Router 的根布局导入 `@docs-sdk-dev/next/styles.css`，即可加载默认样式。使用自定义视觉主题的接入方可通过 `@docs-sdk-dev/react/ui-sdk-layout.css` 和 `@docs-sdk-dev/solid/ui-sdk-layout.css` 使用共享的交互布局样式。

宿主作者也可直接加载 `@docs-sdk-dev/web/site.css` 和 `@docs-sdk-dev/web/default-theme.css`。`@docs-sdk-dev/web/ui-sdk-layout.css` 提供共享交互样式。`@docs-sdk-dev/web/fonts.css` 定义随包字体并引用 `@docs-sdk-dev/web/fonts/*`。已加载完整宿主主题时，沿用主题自身的导入。

Editor 草稿尚未发布到 npm。启用后，本地 DevTools 只在开发环境编译 `@docs-sdk-dev/editor/browser` 并加载 `@docs-sdk-dev/editor/editor.css`；生产站点不需要这两个资源。

Islands Site 的样式位于 `@docs-sdk-dev/web/islands.css`，字体定义位于 `@docs-sdk-dev/web/islands-fonts.css`。自定义宿主使用内置 Islands 布局时，在 Site 基础样式之后加载这两个文件。

启用相应 Solid 主题插件时，导入 `@docs-sdk-dev/solid/banner.css` 和 `@docs-sdk-dev/solid/page-actions.css`。组合方式见[外观指南](/zh-CN/site/appearance/#组合插件)。

[图片放大主题插件](/zh-CN/site/appearance/#允许读者放大图片)使用 `@docs-sdk-dev/solid/image-zoom.css`。Ask AI 使用 `@docs-sdk-dev/solid/ask-ai.css`。

已验证示例的徽标使用 `@docs-sdk-dev/solid/verified-examples.css`。

[手绘风格主题](/zh-CN/site/appearance/#draw-the-site-by-hand)在 Site 中使用 `@docs-sdk-dev/solid/sketch.css`，在 React 和 Next 宿主中使用 `@docs-sdk-dev/react/sketch.css`。两者都导入共享的 `@docs-sdk-dev/web/sketch.css`，它从 `@docs-sdk-dev/web/fonts/*` 加载内置的 Caveat 字体。

React 和 Next 宿主在使用 [React 插件](/zh-CN/site/appearance/#use-the-plugins-in-react-and-next)时导入 `@docs-sdk-dev/react/banner.css`、`@docs-sdk-dev/react/page-actions.css`、`@docs-sdk-dev/react/image-zoom.css`、`@docs-sdk-dev/react/ask-ai.css` 和 `@docs-sdk-dev/react/verified-examples.css`。Solid 和 React 的样式表导入相同的共享文件：`@docs-sdk-dev/web/banner.css`、`@docs-sdk-dev/web/page-actions.css`、`@docs-sdk-dev/web/image-zoom.css`、`@docs-sdk-dev/web/ask-ai.css` 和 `@docs-sdk-dev/web/verified-examples.css`。

Twoslash 类型在 Site 中使用 `@docs-sdk-dev/solid/twoslash.css`，在 React 和 Next 宿主中使用 `@docs-sdk-dev/react/twoslash.css`，两者都导入共享的 `@docs-sdk-dev/web/twoslash.css`。见[在代码块中显示类型](/zh-CN/site/appearance/#show-types-in-code-blocks)。

单独渲染 API 请求面板的宿主可以导入 `@docs-sdk-dev/web/api-request.css`，复用布局和交互样式。

渲染 [Segmented Control](/zh-CN/framework/components/disclosure/segmented-control/) 的模块导入 `@docs-sdk-dev/web/segmented-control.css`，获得轨道、指示器和状态样式。
