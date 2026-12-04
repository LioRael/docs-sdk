# Document Content

## 交互预览

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## 用法和源码

将从 `@docs-sdk-dev/solid` 导入的 `DocsProvider` 放在组件上方，并传入当前路由的发布物运行时。

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function GuideBody() {
  return (
    <Document.Root
      identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "zh-CN" } }}
      anchorPrefix="help"
    >
      <Document.Title level={2} />
      <Document.Content />
    </Document.Root>
  )
}
```

## 部件结构

在绑定的文档中使用 `Document.Content` 和 `Document.Section`。React 还为编译后的内容产物提供 `DocumentContent`。原生页面的 `Content` 入口使用宿主提供的上下文和规范正文。

## 状态、样式和可访问性

在绑定正文中，使用 `loading` 表示读取尚未完成，使用 `missing` 表示请求的章节不存在，通过 `onError(error, retry)` 提供重试。传入稳定的章节标识。自定义渲染器应保留发布物的标题锚点，确保目录和搜索结果仍能跳转。

## 渲染与投影

React 服务端渲染器可以接收显式产物和自定义渲染器注册。请求时加载的资源仅在浏览器激活。内容投影决定 HTML 与 Markdown 各自能读取什么。

## API 参考

[`@docs-sdk-dev/solid/document`](../../../reference/api/solid-document.md)

[文档组件](document.md)。
