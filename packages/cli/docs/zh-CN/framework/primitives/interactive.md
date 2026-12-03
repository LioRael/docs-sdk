# 交互部件

按需从 `@docs-sdk-dev/solid/content` 或 `@docs-sdk-dev/solid/content/interactive` 导入 Solid 部件。React 部件从 `@docs-sdk-dev/react/content/client` 导入，在 Next.js 的客户端组件中组合。

| 部件                                                                                                                | 提供者与局部契约                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [Code Block](../components/code/code-block.md)                                                        | `Root` 需要一个行为。`Header`、`Title`、`Language`、`Viewport`、`Content`、`LineNumbers`、`Line`、`CollapseTrigger`、`CopyTrigger` 读取该行为。 |
| [Tabs](../components/disclosure/tabs.md) 和 [Code Group](../components/code/code-group.md) | `Root`、`List`、`Trigger`、`Panel`。每组触发器和面板使用同一值。                                                                             |
| [Package Install](../components/code/package-install.md)                                              | 在选项卡部件之外，用 `Command` 和 `CopyTrigger` 读取同一个命令值。                                                                             |
| [Accordion](../components/disclosure/accordion.md)                                                    | `Root`、`Item`、`Header`、`Trigger`、`Panel`。已展开值使用数组。                                                                         |
| [File Tree](../components/disclosure/file-tree.md)                                                    | `Root`、`Node`、`Label`、`Indicator`、`Children`。为条目指定稳定值，并给根节点设置标签。                                                           |
| [Media Zoom](../components/disclosure/media-zoom.md)                                                  | `Root`、`Trigger`、`Preview`、`Title`、`Close`。标题和关闭控件在对话框内部。                                                                  |
| [Reference Preview](../components/references/reference-preview.md)                                    | `Root`、`Trigger`、`Content`、`Close`。React 还提供 `Inline`。                                                                     |
| [Playground](../components/examples/playground.md)                                                    | `Preview`、`Control`、`Label`、`Input`、`Source`、`Reset`。React 还提供 `Root`。                                                     |
| [API Reference](../components/references/api-reference.md)                                            | `Endpoint`、`Parameter`、`Request`、`Control`、`Response`。React 还提供 `Label`。                                                   |

## 替换默认代码查看器

Code Block 根节点可在自定义部件之间共享代码、选中项和可见状态。此示例将行开关放在标题栏之外，并在视口内部提供应用自己的 DOM 样式钩子。`Line` 没有子元素时会自动读取当前源码。

```tsx
import { For } from "solid-js"
import { Button } from "@ui-sdk/solid/button"
import { CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/solid/content/code-block"

export function Commands() {
  const code = createCodeBlockBehavior(() => ({ value: "bun run check\nbun run build" }))
  return <CodeBlock.Root behavior={code}>
    <Button onClick={() => code.selectLine(2)}>Show build command</Button>
    <CodeBlock.Viewport><code>
      <For each={code.lines()}>{(_, index) => (
        <CodeBlock.Line number={index() + 1} class="command-line" />
      )}</For>
    </code></CodeBlock.Viewport>
  </CodeBlock.Root>
}
```

将自定义行设置为块元素，或显式添加换行。可为 `.command-line[data-selected]` 设置样式，需要在代码边缘显示行号时再添加 `LineNumbers`。剪贴板复制的仍是原始源码。

The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.

## 组合部件时保留状态归属

每个正文或预览使用自己的控制器。UI SDK 部件的受控值遵循适配器的变更事件。如果变更会导致引用内容不可用，可以通过事件详情阻止它。宿主管理的 store 可以通过应用操作或指针事件更新。关闭后让焦点回到标准触发器，并保留可移植投影。
