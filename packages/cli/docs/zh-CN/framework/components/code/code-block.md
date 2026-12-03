# Code Block

## 交互预览

The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.

## 用法和源码

| 宿主       | 导入路径                                     |
| -------- | ---------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/code-block` |
| React 19 | `@docs-sdk-dev/react/content/client`     |

* **Solid**

  ```tsx
  import { CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/solid/content/code-block"

  export function Source() {
    const code = createCodeBlockBehavior(() => ({
      value: "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
      language: "ts",
      title: "retention.ts",
    }))
    return <CodeBlock.Root behavior={code}>
      <CodeBlock.Header>
        <CodeBlock.Title /> <CodeBlock.Language />
        <CodeBlock.CopyTrigger label="Copy source">Copy</CodeBlock.CopyTrigger>
        <CodeBlock.CollapseTrigger label="Toggle code visibility">
          {code.collapsed() ? "Expand" : "Collapse"}
        </CodeBlock.CollapseTrigger>
      </CodeBlock.Header>
      <CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport>
    </CodeBlock.Root>
  }
  ```

* **React**

  ```tsx react
  import { useState } from "react"
  import { CodeBlock, createCodeBlockBehavior } from "@docs-sdk-dev/react/content/client"

  export function Source() {
    const [code] = useState(() => createCodeBlockBehavior(() => ({
      value: "const days = 7\nconst dailyGB = 8\nconst storageGB = days * dailyGB",
      language: "ts",
      title: "retention.ts",
    })))
    return <CodeBlock.Root behavior={code}>
      <CodeBlock.Header>
        <CodeBlock.Title />
        <CodeBlock.CopyTrigger label="Copy source">Copy</CodeBlock.CopyTrigger>
        <CodeBlock.CollapseTrigger label="Toggle code visibility">Expand or collapse</CodeBlock.CollapseTrigger>
      </CodeBlock.Header>
      <CodeBlock.Viewport><CodeBlock.Content /></CodeBlock.Viewport>
    </CodeBlock.Root>
  }
  ```

* **Next.js**

  将 React 示例放进以 `"use client"` 开头的文件。从服务端组件传入源码、语言和标题，并在客户端文件创建行为及剪贴板写入器。

交互预览展示组合后的完整实现。可查看 [Solid 源码](https://github.com/LioRael/docs-sdk/blob/main/apps/web/content/examples/_components/framework/controls.solid.tsx)或 [React 源码](https://github.com/LioRael/docs-sdk/blob/main/apps/web/content/examples/_components/framework/controls.react.tsx)。

## 部件结构

`Root` 将行为绑定到 figure。`Header` 可以容纳 `Title`、`Language`、`CollapseTrigger` 和 `CopyTrigger`。在 `Viewport` 中使用 `Content` 显示纯文本，或在 `code` 元素中组合带编号的 `Line` 部件。`LineNumbers` 是独立的行号栏，对屏幕阅读器隐藏。

## 状态、样式和可访问性

`setCollapsed(boolean)` 改变视口的可见性。`selectLine(number)` 接受范围内从 1 开始的整数，并展开代码块。只有一行具有 `data-selected`。宿主可订阅 store，也可提供写入函数。复制使用包含空白字符的原始 `value`，与折叠、选择和行号状态无关。

## 渲染与投影

Markdown 围栏本身就是代码块，语法样式由发布端渲染器管理。原生 `Content` 部件输出纯代码文本，应用自行分词时可将带样式的子元素传给 `Line`。原生行号由 `LineNumbers` 和 `Line` 显式启用，发布端渲染器则可自行决定多行代码的行号策略。标题由宿主提供。在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。

## 为自定义代码行设置样式

在 figure 类名下选取 `[data-line]` 和 `[data-line][data-selected]`。自定义 `Line` 部件之间使用换行或块级布局。调用方可以提供带语法着色的子元素，同时保持原始复制内容。

## API 参考

| Input or method                            | Contract                                                                  |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| `CodeSource.value`                         | Exact plain source used by copy and line splitting                        |
| `language`, `title`                        | Optional strings, read by their parts                                     |
| `write(text)`                              | Clipboard transport, defaulting to the browser Clipboard API when invoked |
| `lines()`                                  | Current source split at line breaks                                       |
| `snapshot()`, `subscribe()`                | Collapse and selected-line state                                          |
| `setCollapsed()`, `selectLine()`, `copy()` | Behavior actions                                                          |

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)。[代码块 store](../../behaviors/content.md#createcodeblockstore)。
