# 组件

根据读者要完成的任务选择组件。可以浏览[完整组件目录](components/catalog.md)，也可以从下面的分组开始。

| 读者要做的事         | 从这里开始                                                                                                                                                                                                                                                             |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 阅读步骤、比较数据或查看结构 | [Callout](components/content/callout.md)、[Table](components/content/table.md)、[File List](components/content/file-list.md)                                                                                           |
| 复制或比较源码        | [Code Block](components/code/code-block.md)、[Code Group](components/code/code-group.md)、[Package Install](components/code/package-install.md)                                                                        |
| 展开章节或切换说明      | [Tabs](components/disclosure/tabs.md)、[Accordion](components/disclosure/accordion.md)、[File Tree](components/disclosure/file-tree.md)                                                                                |
| 查看来源或接口        | [Reference Preview](components/references/reference-preview.md)、[API Request](components/references/api-request.md)                                                                                                                 |
| 在指南或发布物内导航     | [Outline](components/navigation/outline.md)、[Navigation Tree](components/navigation/navigation-tree.md)、[Dimension Picker](components/navigation/dimension-picker.md)                                                |
| 跟踪阅读进度或提交反馈    | [Reading Progress](components/reading/reading-progress.md)、[Feedback](components/reading/feedback.md)、[Appearance](components/reading/appearance.md)                                                                 |
| 运行示例或修改输入      | [Playground](components/examples/playground.md)、[Variant Playground](components/examples/variant-playground.md)、[Resource Preview](components/examples/resource-preview.md)                                          |
| 嵌入文章或查找章节      | [Document](components/document/document.md)、[Document Content](components/document/document-content.md)、[Search](components/document/search.md)、[Agent Actions](components/document/agent-actions.md) |

## 试用组件

The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.

Reader and Author select different documentation instructions. The status shows the selected value.

## 为宿主导入组件

* **Solid**

  使用固定版本的源码工作区，或将其中的 Solid 和 Web 包打包后安装在独立项目中。Solid 2 和 `@solidjs/web` 提供相应渲染器。使用这种分发方式时，从功能对应的公开子路径导入，例如 `@docs-sdk-dev/solid/content/code-block` 或 `@docs-sdk-dev/solid/search`。已发布的 0.3.0 运行时入口见兼容性指南。

* **React**

  使用固定版本的 React 工作区包或本地打出的 tarball，并搭配兼容的 React 19 与 `react-dom`。从 `@docs-sdk-dev/react/content` 导入静态内容，从 `@docs-sdk-dev/react/content/client` 导入交互内容。可在源码目录运行 `bun run test:framework-pack`，验证全新项目安装 tarball 后的用法。

* **Next.js**

  使用固定版本的工作区，或安装打包的 Next 和 React 适配器。从 React 入口导入组件。Next 适配器将发布物加载、路由和元数据与 App Router 集成。将发布物打开操作和路由留在服务端，在客户端组件里定义交互部件和事件处理器。

请使用[软件包兼容性](../reference/compatibility.md)列出的服务端和框架版本。应用需要管理某个界面区域时，可组合[无头部件](primitives.md)或[行为](behaviors.md)。

## 组合组件并设置样式

设置样式前先查看部件列表。显式绑定到 UI SDK 的部件公开与底层控件相同的状态属性和可访问性钩子。用 HTML 实现的部件使用标准元素属性。同一页有多个示例时，请将 CSS 限定在根类名或文档说明的部件选择器内，并在实际渲染的控件上验证标签、焦点和状态变化。
