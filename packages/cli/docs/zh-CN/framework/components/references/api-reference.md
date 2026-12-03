# API Reference

## 交互预览

GET /manifest.json returns the public publication manifest as JSON.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/content`        |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { ApiReference } from "@docs-sdk-dev/solid/content"
import { FieldLabel } from "@ui-sdk/solid/field"

export function ManifestEndpoint() {
  return <ApiReference.Endpoint aria-label="Read the manifest">
    <h3>GET /manifest.json</h3>
    <ApiReference.Parameter>
      <FieldLabel>Accept</FieldLabel>
      <ApiReference.Control value="application/json" readonly />
    </ApiReference.Parameter>
  </ApiReference.Endpoint>
}
```

## 部件结构

`Endpoint` 是章节，`Parameter` 是 UI SDK Field，`Control` 是其原生控件，`Request` 是表单，`Response` 是输出部件。React 也提供 `Label`。Solid 从 `@ui-sdk/solid/field` 导入 `FieldLabel`。

## 状态、样式和可访问性

生成的事实和页面使用同一个端点标识。给字段加标签，并关联帮助和错误文案。请求授权放在传输层。交互表单更新响应状态时，用实时区域宣布。

## 渲染与投影

OpenAPI 提供方负责参考事实和 Markdown 输出，原生部件则用于组合由宿主管理的界面。在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。

## API 参考

[OpenAPI API 声明](../../../reference/api/openapi.md)。[React 交互内容 API 声明](../../../reference/api/react-content-client.md)
