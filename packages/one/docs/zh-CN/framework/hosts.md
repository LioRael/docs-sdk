# 选择 Web 宿主

在同一个 Docs SDK 项目中维护语义内容、模板、来源声明和维度策略。[TypeScript 内容](https://docs-sdk.dev/zh-CN/site/authoring/#用-typescript-构建语义页面)可以跨宿主使用。原生 TSX 采用宿主的框架编写，再由宿主管理路由、渲染和交互。

已有 Astro 项目可参考 [Astro 集成](https://docs-sdk.dev/zh-CN/framework/hosts/astro/)，用静态构建或服务端渲染交付公开文档。

## 快速启动

One 支持目前处于实验阶段：其 API 和入门项目可能在任何版本中变化，暂不建议用于生产站点。One 适配器的本页 API 来自源码工作区。先安装 [One CLI](https://onestack.dev)，再用同一个 Docs SDK 源码快照打包并生成项目，然后在独立目录安装这些包。

```sh
curl -fsSL https://onestack.dev/install.sh | sh
bun install --frozen-lockfile
bundle=$(mktemp -d)
bun run release:pack "$bundle"
node packages/create/dist/cli.js handbook --framework one
cd handbook
npm install "$bundle"/create-docs-sdk-*.tgz "$bundle"/docs-sdk-dev-cli-*.tgz \
  "$bundle"/docs-sdk-dev-core-*.tgz "$bundle"/docs-sdk-dev-reader-*.tgz \
  "$bundle"/docs-sdk-dev-web-*.tgz "$bundle"/docs-sdk-dev-node-*.tgz \
  "$bundle"/docs-sdk-dev-react-*.tgz "$bundle"/docs-sdk-dev-one-*.tgz
npm run check
npm run build
npm start
```

One 自带 React 和工具链，项目不会安装 `react`、`react-dom`、Vite 或 Next.js。入门项目中的 `.npmrc` 和 `bunfig.toml` 会阻止包管理器为 peer 依赖安装 React。如果项目里出现了第二份 React，`npm run dev` 会以 `DOCS_ONE_REACT` 停止，并列出需要移除的包。

`npm run build` 调用 `@docs-sdk-dev/one/build` 的 `buildOne`：编译发布物，在 `routes/(docs-sdk-native)` 下为每个公开原生页面生成路由，运行 `one build`，再检查渲染后 HTML 中的标题锚点。`npm run dev` 调用 `devOne`：内容文件变化时重新构建发布物，并启动 `one dev`。路由 loader 对发布物调用 `watchFile`，已打开的页面会原地更新并保留客户端状态。

文档页面与 React 宿主使用同一个 `PreparedDocsPage` 渲染。在路由的 loader 中返回 `docs.loadPage(slug)`，再把 `useLoader(loader)` 传给入门项目的 `DocsRoute`。`@docs-sdk-dev/one/server` 的 `createDocs` 接受与 Next 适配器相同的发布物加载器，返回可序列化的页面数据及其 head 条目。文档链接使用 One 的 `Link`，侧边栏和相邻页面链接无需整页刷新即可跳转。兜底路由使用 `+ssg`，并调用 `docs.generateStaticParams({ excludeNative: true })`。改名为 `+ssr` 即可按请求渲染。

入门项目以 One API 路由提供搜索、Markdown、Agent 上下文、资源文件、`robots.txt` 和 `sitemap.xml`。`one.config.ts` 通过 `oneRedirects()` 把已发布的重定向交给 One。根目录的 `_middleware.ts` 会向偏好 `text/markdown` 的请求返回 Markdown。

运行 `npm run check` 执行 `docs check` 和 `one check --target web`，运行 `npm run verify` 用 `one verify` 审查生产构建。One 自己的文档会写入 `.one/docs/`，运行 `one mcp` 即可提供给 Agent。Docs SDK 不会向 One 项目添加 MCP 工具。

### One 的限制

* 入门项目只在 Web 上渲染文档，并设置 `native: false`。One 的 iOS 和 Android 目标不渲染 Docs SDK 页面。
* One 只在 `one serve` 和 serverless 目标上运行 middleware，静态渲染期间不运行。Markdown 内容协商需要运行中的服务器，`/api/markdown/` 路由在任何模式下都可用。
* `oneRedirects()` 在 One 加载配置时读取发布物。修改重定向后需要重启 `npm run dev`。
* 搜索、Markdown 和 Agent 路由在请求时从文件系统读取发布物。已验证在 Node 和 Bun 上运行 `one serve`，`cloudflare` 和 `vercel` 部署目标尚未验证。
* 开发模式下，项目中如果装有 React，One 会加载项目里的那份，而构建使用自带的 React。请勿把 React 写入 `package.json`。
* 每个页面的 loader 数据都带有完整导航，One 会把它写进页面 HTML。1,000 个页面时每页约 400 KB，请求时渲染也随之变慢。Solid Site 的 `sidebar: "window"` 设置目前对 One 无效。页面数达到数千时，建议使用 Solid Site。

设置 `DOCS_SDK_PROJECTION_CACHE=on` 可以持久化兼容的 Markdown 投影，设置 `DOCS_SDK_INDEX_CACHE=on` 可以持久化语义实体和搜索文本。宿主在构建和开发服务器重启后复用项目 `.docs-sdk/cache` 下的缓存。投影是否可复用取决于宿主的渲染输入。

设置 `DOCS_SDK_ASSEMBLY_CACHE=on` 后，兼容的 Site 和原生 Web 构建可以共享页面编译结果。独立页面随输入和渲染计划失效。本地声明式 Include 和 JSON 模板随完整快照失效。受保护项目和可执行的组合内容由宿主编译。

安装同一个 Docs SDK 发布版本或源码快照的包。宿主生成用于服务端渲染的编译发布物时，应将该文件保存在公开资源目录之外。公开加载器支持静态生成、搜索及 Markdown。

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

## 在不同宿主间共享主题

跨宿主可以使用同一套主题令牌和样式。两个适配器都导出 `defineTokens`、`resolveTheme` 和 `themeTokenStyles`。原生主题可以继承令牌，并只替换一个令牌在某种外观下的值。Site 在构建样式表时应用令牌。在 React 或 Next.js 中，在宿主样式表或文档头部渲染 `themeTokenStyles(resolveTheme({}, theme.tokens))`。要覆盖区域、布局或内容渲染器，从原生适配器调用 `defineTheme()`。布局会收到 `header`、`navigation`、`article`、`outline`、`footer` 等具名区域，并可将它们与宿主控件组合。共享 Web 模型负责解析导航、搜索结果和受上下文控制的选择，各适配器使用自己的原生组件渲染。Next.js 使用 React 适配器。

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

将仅限服务端的文件传给 `@docs-sdk-dev/one/server` 的 `openAccessPublication(file, access)`，再把得到的加载器作为 `accessPublication` 传给 `createDocs`。受保护的页面通过 `+ssr` 路由渲染，其 loader 返回 `docs.loadPageForRequest(params.slug, request)`。页面及其 head 条目都来自该请求过滤后的视图，受限页面会带上 `noindex`。服务端文件不要放在 `public/` 下。静态构建无法承载受保护的路由。

在 Node 托管的 文档应用中，从 `@docs-sdk-dev/node/publication` 调用 `openWebPublicationView(file, access, request, buildRevision)`。将结果传给 `createCompiledPublication`，然后用这份发布物调用 `createDocsRuntime`。Solid 的发布物入口与 React 的服务端入口公开同一适配器。访问模块、原始服务端文件和请求运行时必须留在服务端边界内。独立 Reader 仍通过通常的 API 使用授权发布数据。

## 激活已安装扩展中的组件

扩展可以为一个组件提供可移植的 Markdown 投影，并通过 `source.packageModule()` 提供独立的浏览器入口。按声明的框架发布 JavaScript 客户端入口，让使用者通过包的 peer dependencies 安装兼容的运行时。生成的 Solid Site、React 和 Next.js 宿主会自动注册已发布的包组件。每种宿主可使用同一个激活文件和相同的 MDX。

浏览器入口会遵循组件的激活策略加载。使用 `activation: "interaction"` 时，读者先看到可移植投影，需要时再打开交互组件。Context 访问受宿主授权范围限制。如果组件只在受保护文档中使用，它不会纳入 React 和 Next.js 的公开客户端注册表，这些宿主仍保留其可移植投影。

在 One 中，`buildPublication()` 准备构建时会在 `.docs-sdk/package-islands.mjs` 生成客户端注册表。
