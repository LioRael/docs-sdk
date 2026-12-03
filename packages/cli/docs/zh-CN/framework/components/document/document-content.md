# Document Content

## 交互预览

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/content`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Document } from "@docs-sdk-dev/solid/document"

export function GuideBody() {
  return <Document.Root identity={{ scope: "framework", id: "content-primitives", dimensions: { locale: "zh-CN" } }} anchorPrefix="help">
    <Document.Title level={2} />
    <Document.Content />
  </Document.Root>
}
```

通过 `DocsProvider` 提供发布物。定制原生页面时，在已注册的原生视图中调用 `Content`，让其作用域可以投影文档正文。

## 部件结构

在绑定的文档中使用 `Document.Content` 和 `Document.Section`。React 还为编译后的内容产物提供 `DocumentContent`。原生页面的 `Content` 入口使用宿主提供的上下文和规范正文。

## 状态、样式和可访问性

保留可移植章节的锚点。局部正文应传入稳定章节标识，无法解析时提供可读的缺失状态。每个路由保留一份规范正文，便于其他工具一致发现标题。

## 渲染与投影

React 服务端渲染器可以接收显式产物和自定义渲染器注册。请求时加载的资源仅在浏览器激活。内容投影决定 HTML 与 Markdown 各自能读取什么。

## API 参考

[React 内容 API 声明](../../../reference/api/react-content.md)。[文档组件](document.md)。
