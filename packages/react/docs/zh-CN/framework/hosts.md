# 选择 Web 宿主

在同一个 Docs SDK 项目中维护语义内容、模板、来源声明和维度策略。[TypeScript 内容](https://docs-sdk.dev/zh-CN/site/authoring/#用-typescript-构建语义页面)可以跨宿主使用。原生 TSX 采用宿主的框架编写，再由宿主管理路由、渲染和交互。

要在已有 Next.js App Router 项目中加载已编译的文档发布物，请在自己的服务端路由中使用 `@docs-sdk-dev/next/server` 的 `createDocs` 和 `publicPublication`。[查看现有项目接入步骤](https://docs-sdk.dev/zh-CN/framework/hosts/next-existing/)。

已有 Astro 项目可参考 [Astro 集成](https://docs-sdk.dev/zh-CN/framework/hosts/astro/)，用静态构建或服务端渲染交付公开文档。

## 匹配你的项目

选择本地清单来查找指南并核对版本要求，也可以手动选择宿主和包管理器。打开推荐链接后，指南会采用相应的阅读选项。

在应用目录中运行 `docs connect --adapt`，核对宿主版本并打开[匹配项目的指南](https://docs-sdk.dev/zh-CN/sdk/project-context/)。

## 快速启动

[打开入门项目指南](https://docs-sdk.dev/zh-CN/framework/hosts/starter/)，或使用下面当前框架的命令。

## 创建文档入门项目

#### React 入门项目

在空目录中新建 React 文档项目。

```sh
npm create docs-sdk@latest handbook -- --framework react
cd handbook
npm install
npm run typecheck
npm run build
npm run start
```

已有项目请看[接入现有应用](hosts.md#existing-host)，不用重新创建项目。

## 接入现有应用

要接入已有应用，请将用到的适配器及其 Docs SDK 依赖一并安装到应用工作区。已经有编译发布物时，可直接在宿主中加载，运行时只需适配器及其依赖。

若 React 应用也负责从源文件编译，构建时运行 `docs prepare-web`。可以使用 `@docs-sdk-dev/react/server` 的 `DocsPage` 取得现成的页面框架，也可以组合[服务端 Document 部件](https://docs-sdk.dev/zh-CN/reference/api/react-document/)制作布局。在嵌入式 React 应用中可使用[绑定 Reader 的 Document 部件](https://docs-sdk.dev/zh-CN/reference/api/react-document-client/)。交互功能从所属领域的入口导入。

将页面编译后的 Context 契约传给 `DocsPage`，以便使用绑定选项卡、阅读选项和内容变体。用 `ReferencePreview` 按需加载已发布的章节。使用 `Playground` 或 `VariantPlayground` 时，由应用提供受信任的示例加载器。

自定义渲染器会通过 `node.anchor` 收到每个标题的规范 ID。请把该 ID 传给渲染出的元素，或调用 `renderDefault()` 保留它。React 入门项目会检查最终的服务端 HTML。自定义服务端发送响应前，可用 `@docs-sdk-dev/web/content-anchors` 的 `checkRenderedDocumentAnchors(html)` 检查。

React 入门项目在读者首次打开搜索时加载对话框。

设置 `DOCS_SDK_PROJECTION_CACHE=on` 可以持久化兼容的 Markdown 投影，设置 `DOCS_SDK_INDEX_CACHE=on` 可以持久化语义实体和搜索文本。宿主在构建和开发服务器重启后复用项目 `.docs-sdk/cache` 下的缓存。投影是否可复用取决于宿主的渲染输入。

设置 `DOCS_SDK_ASSEMBLY_CACHE=on` 后，兼容的 Site 和原生 Web 构建可以共享页面编译结果。独立页面随输入和渲染计划失效。本地声明式 Include 和 JSON 模板随完整快照失效。受保护项目和可执行的组合内容由宿主编译。

安装同一个 Docs SDK 发布版本或源码快照的包。本页跟随源代码更新，使用宿主 API 前请先在已安装包的导出中确认。[软件包兼容性](https://docs-sdk.dev/zh-CN/reference/compatibility/#release-behavior)介绍了如何核对已安装的版本。宿主生成用于服务端渲染的编译发布物时，应将该文件保存在公开资源目录之外。公开加载器支持静态生成、搜索及 Markdown。

## 组合文档

可以在自己的布局里组合 `Document.Root`、`Document.Title`、`Document.Description` 和 `Document.Content`。使用当前路由解析出的文档。自定义服务端布局还能用 `Document.Section` 渲染选中的章节，读取 `Document.Metadata` 和 `Document.Source`，展示 `Document.LastUpdated`，或构建由宿主管理的 `Document.EditLink`。

```tsx react
import { Document } from "@docs-sdk-dev/react/document"
import type { Document as CompiledDocument } from "@docs-sdk-dev/core"

export function HelpArticle({ document }: { document: CompiledDocument }) {
  return (
    <Document.Root>
      <Document.Title document={document} />
      <Document.Description document={document} />
      <Document.Content document={document} />
    </Document.Root>
  )
}
```

如果嵌入式客户端拥有 Reader，将 `DocsProvider` 放在 `Document.Root identity="guide/install"` 上层。[Solid 部件](https://docs-sdk.dev/zh-CN/reference/api/solid-document/)和 [React 客户端部件](https://docs-sdk.dev/zh-CN/reference/api/react-document-client/)都通过该运行时解析文档。版本不可用时用根节点的后备内容，异步读取则提供加载和错误状态。

参阅[目录、阅读与反馈](https://docs-sdk.dev/zh-CN/framework/reading/)。用 `Outline.Root`、`Outline.List` 和根据已解析锚点生成的链接排列语义目录。自定义服务端布局可在 `Document.Root` 启用 `trackOutline`，为文档绑定滚动跟踪。如果由嵌套窗格滚动，用 `data-docs-scroll-root` 标记它。`Reading` 提供进度和偏好设置，`Feedback` 使用宿主提供的提交回调。JavaScript 加载前，链接和已发布的正文就可以使用。

如果宿主自行提供 CSS，参见[只使用自己的样式](https://docs-sdk.dev/zh-CN/framework/custom-layout/#use-your-own-styles)。

## 在不同宿主间共享主题

跨宿主可以使用同一套主题令牌和样式。两个适配器都导出 `defineTokens`、`resolveTheme` 和 `themeTokenStyles`。原生主题可以继承令牌，并只替换一个令牌在某种外观下的值。Site 在构建样式表时应用令牌。在 React 或 Next.js 中，在文档头部渲染 `themeTokenStyles(resolveTheme())` 以提供默认令牌。`DocsPage` 会随页面写入所传主题的令牌。传入 `themeConfig` 可让宿主的主题设置优先于主题令牌；如果宿主自行写入全部令牌 CSS，则传入 `false`。要覆盖区域、布局或内容渲染器，从原生适配器调用 `defineTheme()`。布局会收到 `header`、`navigation`、`article`、`outline`、`footer` 等具名区域，并可将它们与宿主控件组合。共享 Web 模型负责解析导航、搜索结果和受上下文控制的选择，各适配器使用自己的原生组件渲染。Next.js 使用 React 适配器。

如需自定义搜索界面，可组合 `Search.Root`、`Search.Input`、`Search.Item` 和 `Search.Footer`，接入共享搜索状态或自己的异步后端。侧栏或顶栏可使用具名导航视图，并在服务端标记里保留链接。

从 `@docs-sdk-dev/react/search` 导入搜索部件，从 `@docs-sdk-dev/react/content/client` 导入代码部件。

用发布的页面和 Context 契约作为版本链接、绑定选项卡与预览的输入。把文档链接交给宿主路由处理，同时让服务端 HTML 保留 `href`。添加自定义控件前，先用同一篇文档验证宿主的键盘操作和窄屏布局。响应头和缓存策略由宿主设置。接下来可[构建自定义文档布局](https://docs-sdk.dev/zh-CN/framework/custom-layout/)。

默认页面框架会使用[已发布的 `products` 视图](https://docs-sdk.dev/zh-CN/site/navigation/)组织产品切换、侧栏和相邻页面链接。搜索默认限定在当前产品内。入门项目会转发搜索对话框传入的可选 `product` 参数。自定义搜索端点可从请求授权后的发布物调用 `publication.search(query, { product })`。

Solid 和 React 的 `/search-dialog` 入口都提供 `SearchDialog`，可接入当前出版物的搜索。同一框架的 `/access` 入口提供 `DocsAccess`，用于展示宿主选定的登录、拒绝、锁定或账户状态。在服务端完成授权后再创建 Runtime。

## 复用宿主会话

使用 Docs Site 所用的同一份[访问定义](https://docs-sdk.dev/zh-CN/site/access/)。先编译公开和仅供服务端使用的输入，再构建应用。

```sh
docs prepare-web --private-output .docs-sdk/private-publication.json
```

在 Node 托管的 文档应用中，从 `@docs-sdk-dev/node/publication` 调用 `openWebPublicationView(file, access, request, buildRevision)`。将结果传给 `createCompiledPublication`，然后用这份发布物调用 `createDocsRuntime`。Solid 的发布物入口与 React 的服务端入口公开同一适配器。访问模块、原始服务端文件和请求运行时必须留在服务端边界内。独立 Reader 仍通过通常的 API 使用授权发布数据。

## 激活已安装扩展中的组件

扩展可以为一个组件提供可移植的 Markdown 投影，并通过 `source.packageModule()` 提供独立的浏览器入口。按声明的框架发布 JavaScript 客户端入口，让使用者通过包的 peer dependencies 安装兼容的运行时。生成的 Solid Site、React 和 Next.js 宿主会自动注册已发布的包组件。每种宿主可使用同一个激活文件和相同的 MDX。

浏览器入口会遵循组件的激活策略加载。使用 `activation: "interaction"` 时，读者先看到可移植投影，需要时再打开交互组件。Context 访问受宿主授权范围限制。如果组件只在受保护文档中使用，它不会纳入 React 和 Next.js 的公开客户端注册表，这些宿主仍保留其可移植投影。

在已有 React 宿主中，`@docs-sdk-dev/node` 的 `writePackageIslands()` 可从公开 Web 发布物生成客户端注册表。导入生成的 `PackageIslands`，传入 `DocsPage` 的 `islands` 插槽。
