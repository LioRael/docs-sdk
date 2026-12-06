# @docs-sdk-dev/react/server

## 导出 [#exports]

从 `@docs-sdk-dev/react/server` 导入。完整签名见已安装入口的 TypeScript 声明。

### AdjacentPages

### Breadcrumb

### BuiltRequest

### Callout

### Cards

### Content

在 React 视图中渲染语义片段。原生页面的 children 已携带编译后的文档正文。

### ContentProps

### ContentRenderContext

### ContentRendererProps

### ContentRenderers

### DimensionSwitcher

### DocsAccess

渲染宿主授权边界选定的账户控件和状态。

### DocsAccessProps

### DocsLayout

### DocsLayoutProps

### DocsLink

### DocsMetadata

在服务端渲染的 React 文档中输出共享元数据。

### DocsPage

### DocsRegions

### Document

### DocumentContent

### EditionNavigation

### FileList

### Heading

### IslandPreviews

### IslandResourceHints

宿主按阅读顺序提供公开、已解析页面的候选项。

### Media

### MobileTableOfContents

### NativePageModule

### NativePageProps

### Navigation

### NavigationTree

### NavigationTreeInput

### NavigationTreeProps

### Pagination

### PanelProps

### PlaygroundValue

### PreparedDocsPage

Render the active language labels supplied with an already presented page.

### PresentedPage

### ReactDocsTheme

### Reference

### ReferenceTarget

### RequestSnapshot

### ResolvedReference

### Steps

### Table

### TableOfContents

### ThemeRegionProps

### TypeTable

### appearanceScript

### buildRequest

将要发送的 URL、请求头和正文。空的可选值省略，无效 JSON 正文会返回带 `field: "body"` 的错误，供面板定位。

### classifyLink

将解析后的链接分类以便渲染。URL 是否接受及如何清理由投影负责。

### composeThemes

按顺序组合主题插件，合并渲染器，由后续插件包裹较早插件的区域。

### createApiRequestBehavior

### createHeadingBehavior

### createNavigationBehavior

宿主提供当前文档以及可选的、由路由器保留的导航位置。

### createNavigationTreeModel

### createPlaygroundBehavior

### createReferenceBehavior

根据宿主当前的 Reader 解析。打开链接无需读取文章正文。

### credentialKey

### defaultRenderers

### defineRenderers

### defineTheme

### defineThemeProfile

### defineTokens

### initialValues

各字段的初始值取自参数示例和正文示例。凭据初始为空。

### navigationWindow

窗口保留首尾同级条目和进入相邻窗口的链接，禁用 JavaScript 时也能访问。

### parameterKey

字段键为 `param:<in>:<name>`、`credential:<scheme>`、Basic 所用的 `credential:<scheme>:password`，以及 `body`。

### renderArtifact

### renderMetadataHead

### resolveNavigationState

### resolveTheme

### staticRegion

Mark a region component that renders the same markup on every page around its children, such as a site banner.
Soft navigation keeps working with it, since nothing it adds changes between pages.

### themeRenderers

### themeTokenStyles

针对可信宿主选择器的 CSS。可在所选元素设置 `data-docs-theme` 以覆盖系统外观。

### uiSdkTheme

### visibleNavigationSiblings
