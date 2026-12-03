# Steps

## 交互预览

Capture the source inputs first, then publish the documentation artifacts.

## 用法和源码

| 宿主       | 导入路径                          |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Steps } from "@docs-sdk-dev/solid/content"

export function PublishSteps() {
  return <Steps.Root>
    <Steps.Item><Steps.Title>Capture</Steps.Title><p>Read the project inputs.</p></Steps.Item>
    <Steps.Item><Steps.Title>Publish</Steps.Title><p>Write the documentation artifacts.</p></Steps.Item>
  </Steps.Root>
}
```

## 部件结构

`Root` 渲染有序列表。每个 `Item` 可以包含 `Title`、段落和示例，编号由浏览器提供。

## 状态、样式和可访问性

自定义标记时保留有序列表语义。将命令和预期结果放到对应的步骤里，尤其是读者需要先验证输出再继续的地方。

## 渲染与投影

React 组件或 Next.js 服务端组件可直接使用静态入口。需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 用 `<Steps>` 和 `<Step>` 编写可移植的步骤。

## API 参考

[React 内容 API 声明](../../../reference/api/react-content.md)
