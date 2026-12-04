# Callout

## 交互预览

A note titled Keep artifact URLs stable reminds readers to use the manifest's Markdown paths.

## 用法和源码

```tsx
import { Callout } from "@docs-sdk-dev/solid/content"

export function PathNote() {
  return (
    <Callout.Root>
      <Callout.Title>Keep artifact URLs stable</Callout.Title>
      <Callout.Content>Readers resolve the Markdown path recorded in the manifest.</Callout.Content>
    </Callout.Root>
  )
}
```

## 部件结构

`Root` 渲染语义角色为 note 的 `aside`。`Title` 突出主题，`Content` 放置具体说明。

## 状态、样式和可访问性

原生部件没有交互状态。可见标题应直接说明需要注意的结果。在 MDX 中，语义提示块还接受字面量 `type` 和 `title`，由编写 schema 负责处理。

## 渲染与投影

需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 MDX 会把正文投影成 Markdown 提示块。

## API 参考

[`@docs-sdk-dev/solid/content`](../../../reference/api/solid-content.md)
