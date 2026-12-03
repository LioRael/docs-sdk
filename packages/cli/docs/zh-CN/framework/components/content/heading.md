# Heading

## 交互预览

The heading Published artifacts has a stable section link.

## 用法和源码

| 宿主       | 导入路径                          |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Heading } from "@docs-sdk-dev/solid/content"

export function ArtifactsHeading() {
  return <>
    <Heading.Root depth={2} anchor="published-artifacts">Published artifacts</Heading.Root>
    <Heading.Anchor anchor="published-artifacts">Link to published artifacts</Heading.Anchor>
  </>
}
```

## 部件结构

`Root` 根据 `depth` 渲染 `h1` 至 `h6`，并将 `anchor` 设为 ID。`Anchor` 链接到编码后的片段。`CopyTrigger` 通过 `createHeadingBehavior` 复制 URL。

## 状态、样式和可访问性

依据阅读结构选择标题层级。挂载同一内容的两个副本时，使用不同的 ID。为复制触发器提供具体标签，例如「复制发布产物的链接」。

## 渲染与投影

React 和 Next.js 可静态使用 `Heading.Root` 和 `Heading.Anchor`，交互部件 `Heading.CopyTrigger` 则从 `@docs-sdk-dev/react/content/client` 导入。替换编写标题的 HTML 渲染器时，保留 `node.anchor`，使 Markdown 和网页链接一致。

## API 参考

[React 内容 API 声明](../../../reference/api/react-content.md)。[标题行为](../../behaviors/navigation.md#createheadingbehavior)。
