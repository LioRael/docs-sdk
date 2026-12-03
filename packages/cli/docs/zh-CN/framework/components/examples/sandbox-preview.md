# Sandbox Preview

## 用法和源码

| 宿主       | 导入路径                                  |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/sandbox-preview` |
| React 19 | `@docs-sdk-dev/solid/sandbox-preview` |

```ts
import { mountSandboxPreview } from "@docs-sdk-dev/solid/sandbox-preview"
import type { ContextController } from "@docs-sdk-dev/core/context"

export function mountPreview(element: HTMLElement, context: ContextController, signal: AbortSignal) {
  return mountSandboxPreview(element, {
    src: "https://preview.example.test/card/",
    origin: "https://preview.example.test",
    title: "Documentation preview",
    context,
    read: ["framework"],
    signal,
  })
}
```

在 iframe 内，用单独配置的宿主源调用 `connectSandboxPreview(embeddingOrigin, signal)`，并从配置的源提供此 iframe。

## 部件结构

`mountSandboxPreview` 是 Solid 包发布的框架无关 DOM 帮助函数。`connectSandboxPreview` 是 iframe 这一端的接口，提供 `get`、`set` 和 `subscribe`。

## 状态、样式和可访问性

宿主校验来源窗口、源、通道和显式授权的键。可写键还必须可读且能通过上下文控制器校验。iframe 重新加载后协商新通道。所属组件离开路由时，取消两端连接。

## 渲染与投影

桥接器应在挂载后运行，适用于任意 DOM 宿主，包括 React 或 Next.js 客户端组件。发布的 Markdown 保留后备内容。部署此示例需要独立的预览源。

## API 参考

[岛组件和资源行为](../../behaviors/resources.md)。
