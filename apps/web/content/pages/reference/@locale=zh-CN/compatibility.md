---
translatedFrom: "a04620b314865cb4be18c091a04b3c9de6266ff107b940c6293727ce501fd084"
description: "安装前核对运行时要求、软件包版本和框架边界。"
---

# 运行时和软件包兼容性

生产端 CLI 和 Site 构建要求 Node.js 22.12 或更新版本。源码仓库用 Bun 进行工作区开发。消费者仍可使用现有包管理器。准确的依赖版本和 peer 版本见已安装的包清单。

| 使用场景        | 运行时边界                                                                           |
| --------------- | ------------------------------------------------------------------------------------ |
| 静态 Site       | Node 构建输出文件，由静态托管提供。                                                  |
| Site SSR        | Node 进程通过 `docs start` 提供站点。用支持这些命令的发行版运行 `docs build --ssr`。 |
| Solid Framework | 渲染 API 面向 Solid 2。检查所用运行时、渲染器和 UI SDK 软件包的 peer 要求。          |
| 自定义宿主      | 为可移植 Reader 提供字节访问和 SHA-256 实现。React 宿主可以读取同一发布物。          |
| Node 消费端     | Reader 的 Node 子路径相对于导入模块解析已安装的文档。                                |
| 编译器或提供方  | Core 处理框架无关的事实和投影。输入需要时再安装 TypeScript 或 OpenAPI 提供方。       |

安装对应框架依赖后，Site 可以挂载声明的 Solid、React、Vue 或 Svelte 岛组件。页面的其余区域仍由 Site 渲染。岛组件只为局部代码接入框架，完整宿主适配器还管理更大的渲染边界。

## npm 已发布的 0.3.0 与源码发行版 [#published-030-and-the-source-distribution]

本页涉及的 npm 版本支持静态 Site。通过 `@docs-sdk-dev/core/reader`（`createReader`、`openPinnedReader`）读取文档，通过 `@docs-sdk-dev/framework-solid` 使用 `createDocsRuntime` 和 `DocsProvider`。运行已安装 CLI 的 `docs guide` 查看那个版本实际提供的命令。本手册里的独立 Reader、Linker、Core 编写入口、来源预设和合并后的 Solid 运行时由源码发行版提供。即使工作区清单的版本号相同，也要确认相应的导出确已随 npm 发布。

文档提供的导入失败时，将安装版本与参考手册所对应的版本比较，再查看包的导出表。开发中的工作区可能包含旧 npm 版本没有的入口。升级后的检查见[诊断指南](/zh-CN/reference/diagnostics/)。

### 对照 npm 验证导入 [#verify-an-import-against-npm]

[公开模块索引](/zh-CN/reference/api/module-index/)描述构建本手册所用的源码发行版。2026 年 12 月 3 日，npm 提供的 CLI、Core、Site、TypeScript、OpenAPI、Solid、Framework Solid 和 `create-docs-sdk` 版本为 0.3.0。独立 Reader、Linker、Node、Web、React 和 Next 包可从源码工作区使用。曾发布的软件包中，也有不少新的子路径仅存在于源码。

在实际使用方中执行以下命令，检查发布的包和已安装的声明入口，然后再复制导入路径。

```sh
npm view @docs-sdk-dev/core@0.3.0 exports --json
node --input-type=module -e 'console.log(import.meta.resolve("@docs-sdk-dev/core/reader"))'
```

包名、子路径和导出名称可以在 API 发生变化时保持不变。查看已安装包的声明，并运行其随附的 `docs guide` 了解匹配版本的流程。[选择 Site、Framework 或 SDK](/zh-CN/get-started/choosing-an-approach/)说明各种用途需要的运行时。

如果旧脚手架只安装了 `@docs-sdk-dev/site`，升级到独立 CLI 的发行版时，请同时安装匹配版本的 `@docs-sdk-dev/cli`。旧有的 `docs-site` 脚本会转发到这个 CLI，也可以把脚本更新为使用 `docs`。升级后构建，并核对原有页面路径。

## 样式表与资源 [#stylesheets-and-assets]

React 应用使用文档组件时，从宿主样式表入口导入 `@docs-sdk-dev/react/styles.css`。在 Next.js App Router 的根布局导入 `@docs-sdk-dev/next/styles.css`，即可加载默认样式。使用自定义视觉主题的接入方可通过 `@docs-sdk-dev/react/ui-sdk-layout.css` 和 `@docs-sdk-dev/solid/ui-sdk-layout.css` 使用共享的交互布局样式。

宿主作者也可直接加载 `@docs-sdk-dev/web/site.css` 和 `@docs-sdk-dev/web/default-theme.css`。`@docs-sdk-dev/web/ui-sdk-layout.css` 提供共享交互样式。`@docs-sdk-dev/web/fonts.css` 定义随包字体并引用 `@docs-sdk-dev/web/fonts/*`。已加载完整宿主主题时，沿用主题自身的导入。

启用相应 Solid 主题插件时，导入 `@docs-sdk-dev/solid/banner.css` 和 `@docs-sdk-dev/solid/page-actions.css`。组合方式见[外观指南](/zh-CN/site/appearance/#组合插件)。

[图片放大主题插件](/zh-CN/site/appearance/#允许读者放大图片)使用 `@docs-sdk-dev/solid/image-zoom.css`。Ask AI 使用 `@docs-sdk-dev/solid/ask-ai.css`。

已验证示例的徽标使用 `@docs-sdk-dev/solid/verified-examples.css`。

React 和 Next 宿主在使用 [React 插件](/zh-CN/site/appearance/#use-the-plugins-in-react-and-next)时导入 `@docs-sdk-dev/react/banner.css`、`@docs-sdk-dev/react/page-actions.css`、`@docs-sdk-dev/react/image-zoom.css`、`@docs-sdk-dev/react/ask-ai.css` 和 `@docs-sdk-dev/react/verified-examples.css`。Solid 和 React 的样式表导入相同的共享文件：`@docs-sdk-dev/web/banner.css`、`@docs-sdk-dev/web/page-actions.css`、`@docs-sdk-dev/web/image-zoom.css`、`@docs-sdk-dev/web/ask-ai.css` 和 `@docs-sdk-dev/web/verified-examples.css`。

Twoslash 类型在 Site 中使用 `@docs-sdk-dev/solid/twoslash.css`，在 React 和 Next 宿主中使用 `@docs-sdk-dev/react/twoslash.css`，两者都导入共享的 `@docs-sdk-dev/web/twoslash.css`。见[在代码块中显示类型](/zh-CN/site/appearance/#show-types-in-code-blocks)。
