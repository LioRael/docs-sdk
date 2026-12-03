# 基础部件

需要用不同布局呈现已有的交互时，可使用基础部件。各框架入口导出具名部件及其元素、状态和可访问性契约。

| 部件                 | 从这里开始                                            |
| ------------------ | ------------------------------------------------ |
| 标题、提示、表格、步骤、媒体和链接  | [内容部件](primitives/content.md)     |
| 代码、选项、控件和请求表单      | [交互部件](primitives/interactive.md) |
| 文档作用域、章节、元数据、来源和目录 | [文档部件](primitives/document.md)    |
| 导航、搜索、阅读、反馈和维度     | [应用部件](primitives/application.md) |

`Table.HeaderCell` 接受原生元素属性。`ContentTabs.Trigger` 在根上下文中注册值，并从 UI SDK 接收键盘语义与状态属性。`CodeBlock.Viewport` 从 `CodeBlock.Root` 读取宿主管理的代码状态。

## 选择渲染器

* **Solid**

  为当前发布物安装受支持版本的 `@docs-sdk-dev/solid`、`solid-js` 和 `@solidjs/web`。通过领域入口导入，例如 `@docs-sdk-dev/solid/content/choices`。在 JSX 中调用 accessor，将 signal 传给受控属性，并在拥有响应式生命周期的作用域中注册浏览器观察器。

* **React**

  从 `@docs-sdk-dev/react/content` 导入静态内容，从 `@docs-sdk-dev/react/content/client` 或领域入口导入交互部件。组件使用订阅时保持同一个 store 实例。React 的 JSX 元素属性使用 `className` 和 `tabIndex`。

* **Next.js**

  在服务端组件中组合可用于服务端的静态部件。动态部件对象、Hook 和宿主处理器放在以 `"use client"` 开头的模块中。把字符串、ID 和其他可序列化值传给该模块，再在客户端绑定行为。

## 自定义部件

使用 UI SDK 的 `render` 属性替换底层元素时，保留生成的属性、事件和 ref。对于原生元素或 Docs SDK 函数实现的部件，使用其声明的元素属性，或在外面添加容器。根据 UI SDK 的状态属性设置样式，验证键盘操作、可见焦点指示和明确的可访问名称。

将可供作者阅读的内容保留在可移植正文里，供 Markdown 和非浏览器端使用。替换已编写的内容渲染器时，保留规范锚点。由 Framework 管理浏览器生命周期的片段，调用 `renderDefault()` 来渲染。
