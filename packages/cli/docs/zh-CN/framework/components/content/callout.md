# Callout

## 交互预览

A note titled Keep artifact URLs stable reminds readers to use the manifest's Markdown paths.

## 用法和源码

| 宿主       | 导入路径                          |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Callout } from "@docs-sdk-dev/solid/content"

export function PathNote() {
  return <Callout.Root>
    <Callout.Title>Keep artifact URLs stable</Callout.Title>
    <Callout.Content>Readers resolve the Markdown path recorded in the manifest.</Callout.Content>
  </Callout.Root>
}
```

## 部件结构

`Root` 渲染语义角色为 note 的 `aside`。`Title` 突出主题，`Content` 放置具体说明。Solid 的根节点接受 `class`，React 则接受标准 `aside` 属性。

## 状态、样式和可访问性

原生部件没有交互状态。可见标题应直接说明需要注意的结果。在 MDX 中，语义提示块还接受字面量 `type` 和 `title`，由编写 schema 负责处理。

## 渲染与投影

React 组件或 Next.js 服务端组件可直接使用静态入口。需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 MDX 会把正文投影成 Markdown 提示块。

## API 参考

[React 内容 API 声明](../../../reference/api/react-content.md)
