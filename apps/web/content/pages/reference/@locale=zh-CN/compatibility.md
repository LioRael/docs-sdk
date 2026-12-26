---
description: "安装前核对运行时要求、软件包版本和框架边界。"
---

# 运行时和软件包兼容性

下表取自构建本手册时各包的 `package.json`（CLI {{docsSourceVersion}}）。按项目选用对应行。Site 默认使用 Solid，也可以把 `site.renderer` 设为 `"react"`。

| 工具或宿主                             | Node.js               | 框架依赖或用途                                               |
| -------------------------------------- | --------------------- | ------------------------------------------------------------ |
| CLI                                    | {{cliNode}}           | 运行 `docs` 命令                                             |
| Site                                   | {{siteRuntime#node}}  | 静态构建，或用 `docs build --ssr` 和 `docs start` 按请求渲染 |
| Solid                                  | {{solidRuntime#node}} | {{solidRuntime#peers}}                                       |
| React                                  | {{reactRuntime#node}} | {{reactRuntime#peers}}                                       |
| Next.js                                | {{nextRuntime#node}}  | {{nextRuntime#peers}}                                        |
| [Astro](/zh-CN/framework/hosts/astro/) | {{astroRuntime#node}} | {{astroRuntime#peers}}                                       |
| Vite                                   | {{viteRuntime#node}}  | {{viteRuntime#peers}}                                        |

使用 Solid 渲染网页时，还需安装 @solidjs/web@{{solidRuntime#web}}。

## 核对已安装的版本 [#release-behavior]

官网可能先于 npm 更新。请从同一发行版安装各个 Docs SDK 包。在项目目录中查看实际安装的版本，再按版本号查询依赖和公开入口。以下以 React 为例。

```sh
npm ls @docs-sdk-dev/react
npm view '@docs-sdk-dev/react@<version>' engines peerDependencies exports --json
```

将 `<version>` 换成第一条命令显示的版本号。升级前请查看[对应包的更新日志](https://github.com/LioRael/docs-sdk/blob/main/packages/react/CHANGELOG.md)。

## Workbench [#workbench]

Workbench 是需要显式启用的本地编辑器。对受信任的项目运行 `docs dev --workbench --port 4173`，打开 `http://localhost:4173/__docs/workbench`。编辑 Markdown、MDX 或受支持的模板文档，查看预览后再保存。应用时会核对源码修订。如果源文件已更新，请查看新内容并重新预览。生成页面可以根据需要通过脚手架预览创建可编辑的文档。

该路由默认关闭，只接受本机连接及同源编辑请求，客户端脚本按需加载。发布后的站点不包含 Workbench。`@docs-sdk-dev/site/workbench-bundle` 子路径是 Site 内部使用的开发脚本入口。

## 浏览器 WebMCP [#webmcp]

`@docs-sdk-dev/node/config` 提供 `publish.webMcp()`，可启用独立的浏览器工具页面。这个发布目标需要 Markdown，普通文档页面不会加载它的脚本。

```ts
import { defineConfig, definePublication, publish } from "@docs-sdk-dev/node/config"

export default defineConfig({
  publication: definePublication({ targets: [publish.web(), publish.webMcp()] }),
})
```

构建并提供站点后，打开部署路径下的 `delivery/webmcp/index.html`。支持 `document.modelContext.registerTool` 的浏览器会注册只读的 `read_documentation`。传入空对象可以列出公开文档的键和标题，传入 `{ key }` 可以读取准确匹配的 Markdown。找不到键时返回错误。工具使用公开清单，只读取同一发布物内的文件。浏览器缺少该 API 时仍可使用页面上的文档索引和完整 Markdown 链接。Agent 客户端需要连接服务时，可使用 [CLI 的 MCP 传输方式](/zh-CN/reference/cli/#integrate-with-another-tool)。

## Node 内部入口 [#internal-node-entrypoints]

Node 包为工作区包提供具名能力入口，例如 `@docs-sdk-dev/node/internal/project`。例如 Site 和 CLI 通过 `internal/project` 共用项目捕获。这些内部入口没有对外兼容承诺。接入宿主请使用公开的 Node 配置、资源或发布物入口，编译用 Core，读取产物用 Reader。

## 样式表与资源 [#stylesheets-and-assets]

React 应用使用文档组件时，从宿主样式表入口导入 `@docs-sdk-dev/react/styles.css`。在 Next.js App Router 的根布局导入 `@docs-sdk-dev/next/styles.css`，即可加载默认样式。使用自定义视觉主题的接入方可通过 `@docs-sdk-dev/react/ui-sdk-layout.css` 和 `@docs-sdk-dev/solid/ui-sdk-layout.css` 使用共享的交互布局样式。

宿主作者也可直接加载 `@docs-sdk-dev/web/site.css` 和 `@docs-sdk-dev/web/default-theme.css`。`@docs-sdk-dev/web/ui-sdk-layout.css` 提供共享交互样式。`@docs-sdk-dev/web/fonts.css` 定义随包字体并引用 `@docs-sdk-dev/web/fonts/*`。已加载完整宿主主题时，沿用主题自身的导入。

Editor 草稿尚未发布到 npm。启用后，本地 DevTools 只在开发环境编译 `@docs-sdk-dev/editor/browser` 并加载 `@docs-sdk-dev/editor/editor.css`；生产站点不需要这两个资源。

Islands Site 的样式位于 `@docs-sdk-dev/web/islands.css`，字体定义位于 `@docs-sdk-dev/web/islands-fonts.css`。自定义宿主使用内置 Islands 布局时，在 Site 基础样式之后加载这两个文件。

启用相应 Solid 主题插件时，导入 `@docs-sdk-dev/solid/banner.css` 和 `@docs-sdk-dev/solid/page-actions.css`。组合方式见[外观指南](/zh-CN/site/appearance/#组合插件)。

[图片放大主题插件](/zh-CN/site/appearance/#允许读者放大图片)使用 `@docs-sdk-dev/solid/image-zoom.css`。Ask AI 使用 `@docs-sdk-dev/solid/ask-ai.css`。

已验证示例的徽标使用 `@docs-sdk-dev/solid/verified-examples.css`。

[手绘风格主题](/zh-CN/site/sketch/)在 Site 中使用 `@docs-sdk-dev/solid/sketch.css`，在 React 和 Next 宿主中使用 `@docs-sdk-dev/react/sketch.css`。两者都导入共享的 `@docs-sdk-dev/web/sketch.css`，它从 `@docs-sdk-dev/web/fonts/*` 加载内置的 Caveat 字体。

React 和 Next 宿主在使用 [React 插件](/zh-CN/site/appearance/#use-the-plugins-in-react-and-next)时导入 `@docs-sdk-dev/react/banner.css`、`@docs-sdk-dev/react/page-actions.css`、`@docs-sdk-dev/react/image-zoom.css`、`@docs-sdk-dev/react/ask-ai.css` 和 `@docs-sdk-dev/react/verified-examples.css`。Solid 和 React 的样式表导入相同的共享文件：`@docs-sdk-dev/web/banner.css`、`@docs-sdk-dev/web/page-actions.css`、`@docs-sdk-dev/web/image-zoom.css`、`@docs-sdk-dev/web/ask-ai.css` 和 `@docs-sdk-dev/web/verified-examples.css`。

Twoslash 类型在 Site 中使用 `@docs-sdk-dev/solid/twoslash.css`，在 React 和 Next 宿主中使用 `@docs-sdk-dev/react/twoslash.css`，两者都导入共享的 `@docs-sdk-dev/web/twoslash.css`。见[在代码块中显示类型](/zh-CN/site/appearance/#show-types-in-code-blocks)。

单独渲染 API 请求面板的宿主可以导入 `@docs-sdk-dev/web/api-request.css`，复用布局和交互样式。

渲染 [Segmented Control](/zh-CN/framework/components/disclosure/segmented-control/) 的模块导入 `@docs-sdk-dev/web/segmented-control.css`，获得轨道、指示器和状态样式。

使用[项目指南选择器](/zh-CN/sdk/project-context/#your-releases)时，一并导入 `@docs-sdk-dev/web/project-guide.css`。
