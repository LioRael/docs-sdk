# Document Content

## 交互预览

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## 用法和源码

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function GuideBody() {
  return <Document.Root identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "zh-CN" } }} anchorPrefix="help">
    <Document.Title level={2} />
    <Document.Content />
  </Document.Root>
}
```

在文档上方放置宿主的 `DocsProvider`，为当前路由提供发布物运行时。

## 部件结构

在绑定的文档中使用 `Document.Content` 和 `Document.Section`。React 还为编译后的内容产物提供 `DocumentContent`。原生页面的 `Content` 入口使用宿主提供的上下文和规范正文。

## 状态、样式和可访问性

保留可移植章节的锚点。局部正文应传入稳定章节标识，无法解析时提供可读的缺失状态。每个路由保留一份规范正文，便于其他工具一致发现标题。

## 渲染与投影

React 服务端渲染器可以接收显式产物和自定义渲染器注册。请求时加载的资源仅在浏览器激活。内容投影决定 HTML 与 Markdown 各自能读取什么。

## API 参考

[`@docs-sdk-dev/solid/document`](../../../reference/api/solid-document.md)

。[文档组件](document.md)。
