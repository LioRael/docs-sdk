# Document

## 交互预览

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## 用法和源码

将从 `@docs-sdk-dev/solid` 导入的 `DocsProvider` 放在组件上方，并传入当前路由的发布物运行时。

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function EmbeddedGuide() {
  return (
    <Document.Root
      identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "zh-CN" } }}
      anchorPrefix="embedded"
    >
      <Document.Title level={2} />
      <Document.Description />
      <Document.Content />
      <Document.Outline />
    </Document.Root>
  )
}
```

## 部件结构

`Document.Root` 建立文档作用域。部件包含 `Title`、`Description`、`Content`、`Section`、`Metadata`、`Source`、`LastUpdated`、`EditLink` 和 `Outline`。直接传入编译后的文档时，用 React 静态文档入口；与 Reader 绑定时，用客户端入口。

## 状态、样式和可访问性

将无法解析文档时的提示放在 `Document.Root` 的 `fallback` 中。正文加载提示使用 `Document.Content` 的 `loading`。`Document.Title` 默认使用一级标题，嵌入宿主页面时可通过 `level` 选择合适层级。为同页的多个文章实例设置不同的 `anchorPrefix`，确保各自目录链接指向对应文章。

## 渲染与投影

React 和 Next.js 可以在服务端组件中组合静态框架，有需要时再从客户端入口渲染已绑定的行为。文档已经发布可移植内容。实时示例从公开清单中解析官方指南。

## API 参考

[`@docs-sdk-dev/solid/document`](../../../reference/api/solid-document.md)
