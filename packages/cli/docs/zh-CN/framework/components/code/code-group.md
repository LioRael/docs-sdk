# Code Group

## 交互预览

Choose Inspect or Build to read the corresponding command.

## 用法和源码

| 宿主       | 导入路径                                  |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/choices` |
| React 19 | `@docs-sdk-dev/react/content/client`  |

```tsx
import { CodeGroup, CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/solid/content"

export function Commands() {
  const check = createCodeBlockBehavior(() => ({ value: "bun run check", language: "sh" }))
  const build = createCodeBlockBehavior(() => ({ value: "bun run build", language: "sh" }))
  return <CodeGroup.Root defaultValue="check">
    <CodeGroup.List aria-label="Commands">
      <CodeGroup.Trigger value="check">Check</CodeGroup.Trigger>
      <CodeGroup.Trigger value="build">Build</CodeGroup.Trigger>
    </CodeGroup.List>
    <CodeGroup.Panel value="check"><CodeBlock.Root behavior={check}><CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport></CodeBlock.Root></CodeGroup.Panel>
    <CodeGroup.Panel value="build"><CodeBlock.Root behavior={build}><CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport></CodeBlock.Root></CodeGroup.Panel>
  </CodeGroup.Root>
}
```

## 部件结构

`Root`、`List`、`Trigger` 和 `Panel` 是 [Content Tabs](../disclosure/tabs.md) 的别名。对应的触发器和面板使用同一个值。

## 状态、样式和可访问性

选项卡列表管理焦点语义，接受受控或非受控选择。为整组比较命名，并给各触发器简短且可区分的标签。读者需要复制当前源码时，可添加复制控件。

## 渲染与投影

在 MDX 中，`<CodeGroup>` 接受各自带标签的字面量代码围栏，编写渲染器提供可读后备内容。原生组合需要复制或折叠时，为每个面板提供自己的 `CodeBlock` 行为。在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。

## API 参考

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)
