# 选择 Web 宿主

在同一个 Docs SDK 项目中维护语义内容、模板、来源声明和维度策略。[TypeScript 内容](../site/authoring.md#用-typescript-构建语义页面)可以跨宿主使用。原生 TSX 采用宿主的框架编写，再由宿主管理路由、渲染和交互。

* **Solid**

  运行 `docs init handbook` 创建独立 Site。在现有 Solid 2 应用中，使用 `@docs-sdk-dev/solid`，并参考[在服务端渲染指南](rendering.md#render-a-guide-on-the-server)。

* **React**

  用 `docs init handbook --framework react` 创建 React 宿主示例。在现有 React 应用中，先运行 `docs prepare-web` 编译服务端渲染输入。可以使用 `@docs-sdk-dev/react/server` 的 `DocsPage` 取得现成的页面框架，也可以组合[服务端 Document 部件](../reference/api/react-document.md)制作布局。在嵌入式 React 应用中可使用[绑定 Reader 的 Document 部件](../reference/api/react-document-client.md)。交互功能从所属领域的入口导入。

  将页面编译后的 Context 契约传给 `DocsPage`，以便使用绑定选项卡、阅读选项和内容变体。用 `ReferencePreview` 按需加载已发布的章节。使用 `Playground` 或 `VariantPlayground` 时，由应用提供受信任的示例加载器。

  自定义渲染器会通过 `node.anchor` 收到每个标题的规范 ID。请把该 ID 传给渲染出的元素，或调用 `renderDefault()` 保留它。React 入门项目会检查最终的服务端 HTML。自定义服务端发送响应前，可用 `@docs-sdk-dev/react/validation` 的 `checkRenderedDocumentAnchors(html)` 检查。

  浏览器入口可从 `@docs-sdk-dev/react/search-dialog` 导入 `SearchDialog`，从 `@docs-sdk-dev/react/appearance` 导入 `ThemeSwitcher`，从 `@docs-sdk-dev/react/context` 导入 `ContextSurface`。React 入门项目使用这些入口，首次打开搜索时才加载对话框。

* **Next.js**

  用 `docs init handbook --framework next` 创建 App Router 项目。生成的构建脚本会先运行 `docs prepare-web`，再运行 `next build`。在已有 App Router 中，可以用 `@docs-sdk-dev/next/server` 的 `createDocs` 和 `openPublication` 接入现有发布物。用 `generateStaticParams` 生成公开指南的参数，用 `getMetadata` 获取标题和规范路由。在根布局导入 `@docs-sdk-dev/next/styles.css`，为包括 webpack 在内的构建加载默认样式。

  生成项目的 `npm run dev` 会调用 `@docs-sdk-dev/next/build` 的 `devNext`：内容文件变化时重新构建发布物，并启动 `next dev`。在根布局中渲染一次 `@docs-sdk-dev/next/server` 的 `<DocsDevRefresh docs={docs} />`，每次重新构建后，已打开的页面会原地刷新，并保留滚动位置和客户端状态。重新构建失败时，页面保留上一次成功的构建，并显示错误，直到修复生效。生产环境中该组件不渲染任何内容。

  将 `getPage` 返回的页面传给 `DocsPage`，即可自动携带 Context。原生路由组件及其加载器留在服务端，事件处理器放在客户端组件中，并只接收公开、可序列化的属性。在客户端组件中定义跨框架预览加载器，并等相应的岛激活时再导入框架。部署到 Vercel 时，将编译后的发布物纳入应用的部署追踪，并在接入真实流量前验证预览。

  Next 入门项目为公开原生页面生成 App Router 入口，使某个页面使用的客户端组件无需进入其他指南的初始脚本。已有 App Router 可以通过 `buildPublication` 和 `buildNext` 的 `NativeRoutes` 参数启用此功能。共享一个导出 `docs` 和 `renderDocsPage` 的宿主模块，再在兜底路由使用 `docs.generateStaticParams({ excludeNative: true })`。把 `app/(docs-sdk-native)` 留给生成的入口。

  在 `resourceProvider({ buildProfiles })` 中注册资源构建配置。对于捕获的 JavaScript、TypeScript 和 CSS，可以用 `@docs-sdk-dev/next/build-profile` 的 `esbuildBuildProfile()`，也可以通过 `defineBuildProfile()` 自定义适配器。有可移植 Markdown 后备内容的配置可以通过 `Example` 引用提供受信任的交互预览。Next 入门项目提供发布后的资源，并在 `npm run build` 中检查预渲染 HTML。

安装同一 Docs SDK 发布版本的各包。`docs prepare-web` 会写入供受信任服务端读取的 `.docs-sdk/web-publication.json`，请将它保存在公开资源目录之外。公开加载器支持静态生成、搜索及 Markdown。

## 组合文档

可以在自己的布局里组合 `Document.Root`、`Document.Title`、`Document.Description` 和 `Document.Content`。React 服务端部件显式接收编译后的文档。自定义服务端布局还能用 `Document.Section` 渲染选中的章节，读取 `Document.Metadata` 和 `Document.Source`，展示 `Document.LastUpdated`，或构建由宿主管理的 `Document.EditLink`。

```tsx react
import { Document } from "@docs-sdk-dev/react/document"
import type { Document as CompiledDocument } from "@docs-sdk-dev/core"

export function HelpArticle({ document }: { document: CompiledDocument }) {
  return <Document.Root>
    <Document.Title document={document} />
    <Document.Description document={document} />
    <Document.Content document={document} />
  </Document.Root>
}
```

如果嵌入式客户端拥有 Reader，将 `DocsProvider` 放在 `Document.Root identity="guide/install"` 上层。[Solid 部件](../reference/api/solid-document.md)和 [React 客户端部件](../reference/api/react-document-client.md)都通过该运行时解析文档。版本不可用时用根节点的后备内容，异步读取则提供加载和错误状态。

参阅[目录、阅读与反馈](reading.md)。用 `Outline.Root`、`Outline.List` 和根据已解析锚点生成的链接排列语义目录。自定义服务端布局可在 `Document.Root` 启用 `trackOutline`，为文档绑定滚动跟踪。如果由嵌套窗格滚动，用 `data-docs-scroll-root` 标记它。`Reading` 提供进度和偏好设置，`Feedback` 使用宿主提供的提交回调。JavaScript 加载前，链接和已发布的正文就可以使用。

## 在不同宿主间共享主题

跨宿主可以使用同一套主题令牌和样式。两个适配器都导出 `defineTokens`、`resolveTheme` 和 `themeTokenStyles`。原生主题可以继承令牌，并只替换一个令牌在某种外观下的值。Site 在构建样式表时应用令牌。在 React 或 Next.js 中，在宿主样式表或文档头部渲染 `themeTokenStyles(resolveTheme({}, theme.tokens))`。要覆盖区域、布局或内容渲染器，从原生适配器调用 `defineTheme()`。布局会收到 `header`、`navigation`、`article`、`outline`、`footer` 等具名区域，并可将它们与宿主控件组合。共享 Web 模型负责解析导航、搜索结果和受上下文控制的选择，各适配器使用自己的原生组件渲染。Next.js 使用 React 适配器。

如需自定义搜索界面，可组合 `Search.Root`、`Search.Input`、`Search.Item` 和 `Search.Footer`，接入共享搜索状态或自己的异步后端。侧栏或顶栏可使用具名导航视图，并在服务端标记里保留链接。Solid 从 `@docs-sdk-dev/solid/search` 导出这些部件，React 则从 `@docs-sdk-dev/react/client` 导出。如果只需要提供端点，可直接用内置的搜索体验。自定义代码视图时，Solid 内容入口及 React 客户端入口都提供 `CodeBlock` 和 `createCodeBlockBehavior`。交互控件水合前仍可阅读代码。

用发布的页面和 Context 契约作为版本链接、绑定选项卡与预览的输入。把文档链接交给宿主路由处理，同时让服务端 HTML 保留 `href`。添加自定义控件前，先用同一篇文档验证宿主的键盘操作和窄屏布局。响应头和缓存策略由宿主设置。接下来可[构建自定义文档布局](custom-layout.md)。

React 和 Next.js 的默认页面框架会使用[已发布的 `products` 视图](../site/navigation.md)组织产品切换、侧栏和相邻页面链接。搜索默认限定在当前产品内。入门项目会转发搜索对话框传入的可选 `product` 参数。自定义搜索端点可从请求授权后的发布物调用 `publication.search(query, { product })`。

## 复用宿主会话

使用 Docs Site 所用的同一份[访问定义](../site/access.md)。先编译公开和仅供服务端使用的输入，再构建应用。

```sh
docs prepare-web --private-output .docs-sdk/private-publication.json
```

把服务端文件交给 `@docs-sdk-dev/next/server` 的 `openAccessPublication(file, access)`，再把加载器作为 `accessPublication` 传入 `createDocs`。公开加载器继续负责静态参数和公开元数据。在动态路由中，先调用 `docs.forRequest(request)`，再读取受保护的页面、元数据、搜索结果、事实、Markdown、Agent 上下文或资源。请求视图公开已过滤的 `reader`，以及用于编译发布物并可供服务端组件使用的 `runtime`。用 `docs.forPage(url)` 在 App Router 页面与其元数据之间共享请求级视图。用请求视图的响应辅助函数返回 API 结果，让允许和拒绝的响应都带上私有缓存头。服务端文件要纳入部署的函数追踪，并且位于公开资源路径之外。受保护的路由需要动态宿主。

要将生成的原生路由与支持访问控制的发布物组合，向 `buildPublication` 和 `buildNext` 传入 `{ nativeRoutes, privateOutput }`。生成的路由及注册表只包含公开视图。受保护的 View 由授权发布物上的受信任服务端加载器提供。SDK 在解析请求对应的页面并检查修订版后，才会选择该加载器。如果访问过滤隐藏了视图所需的输入，便渲染授权的语义正文。把受保护的值留在服务端组件中，客户端控件只传公开属性。

在 Node 托管的 Solid 或 React 应用中，从 `@docs-sdk-dev/node/publication` 调用 `openWebPublicationView(file, access, request, buildRevision)`。将结果传给 `createCompiledPublication`，然后用这份发布物调用 `createDocsRuntime`。Solid 的发布物入口与 React 的服务端入口公开同一适配器。访问模块、原始服务端文件和请求运行时必须留在服务端边界内。独立 Reader 仍通过通常的 API 使用授权发布数据。

## 激活已安装扩展中的组件

扩展可以为一个组件提供可移植的 Markdown 投影，并通过 `source.packageModule()` 提供独立的浏览器入口。按声明的框架发布 JavaScript 客户端入口，让使用者通过包的 peer dependencies 安装兼容的运行时。生成的 Solid Site、React 和 Next.js 宿主会自动注册已发布的包组件。每种宿主可使用同一个激活文件和相同的 MDX。

浏览器入口会遵循组件的激活策略加载。使用 `activation: "interaction"` 时，读者先看到可移植投影，需要时再打开交互组件。Context 访问受宿主授权范围限制。如果组件只在受保护文档中使用，它不会纳入 React 和 Next.js 的公开客户端注册表，这些宿主仍保留其可移植投影。

在已有 React 宿主中，`@docs-sdk-dev/node` 的 `writePackageIslands()` 可从公开 Web 发布物生成客户端注册表。导入生成的 `PackageIslands`，传入 `DocsPage` 的 `islands` 插槽。Next 的 `buildPublication()` 会在准备构建时生成注册表。
