# Document

## 交互预览

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/document`       |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function EmbeddedGuide() {
  return <Document.Root identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "zh-CN" } }} anchorPrefix="embedded">
    <Document.Title level={2} />
    <Document.Description />
    <Document.Content />
    <Document.Outline />
  </Document.Root>
}
```

在 Solid 组合外包一层 `DocsProvider`，用发布清单及其文本读取器初始化。

## 部件结构

`Document.Root` 建立文档作用域。部件包含 `Title`、`Description`、`Content`、`Section`、`Metadata`、`Source`、`LastUpdated`、`EditLink` 和 `Outline`。直接传入编译后的文档时，用 React 静态文档入口；与 Reader 绑定时，用客户端入口。

## 状态、样式和可访问性

绑定 Reader 的布局应提供解析不到或加载时的后备内容。同页嵌入多篇文章时给锚点加前缀。正文主标题使用适合宿主的层级，并把各目录限定在其所属文章内。

## 渲染与投影

React 和 Next.js 可以在服务端组件中组合静态框架，有需要时再从客户端入口渲染已绑定的行为。文档已经发布可移植内容。实时示例从公开清单中解析官方指南。

## API 参考

[Solid Document 声明](../../../reference/api/solid-document.md)。[React 服务端 Document 声明](../../../reference/api/react-document.md)。[React 浏览器 Document 声明](../../../reference/api/react-document-client.md)。
