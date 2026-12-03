# 内容部件

Solid 2 使用 `@docs-sdk-dev/solid/content`。React 和 Next.js 服务端组件使用 `@docs-sdk-dev/react/content`。

| 系列                                                                                                                  | 公开部件                                             | 组合方式                                       |
| ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------ |
| [Heading](../components/content/heading.md)                                                             | `Root`、`Anchor`、`CopyTrigger`                    | 设置语义层级和稳定 ID，复制触发器绑定页面 URL getter 和剪贴板写入器。 |
| [Callout](../components/content/callout.md)                                                             | `Root`、`Title`、`Content`                         | 将可见标题和说明放在提示中。                             |
| [Table](../components/content/table.md) 和 [Type Table](../components/content/type-table.md) | `Root`、`Header`、`Body`、`Row`、`Cell`、`HeaderCell` | 把行放入对应行组，使用原生 `scope`，并在根节点提供表题。           |
| [Cards](../components/content/cards.md)                                                                 | `Root`、`Item`、`Link`                             | 为每一项保留独立链接。                                |
| [Steps](../components/content/steps.md)                                                                 | `Root`、`Item`、`Title`                            | 按实际操作顺序排列。                                 |
| [Media](../components/content/media.md)                                                                 | `Root`、`Caption`、`Image`、`Audio`、`Video`         | 提供替代文字和媒体文字稿。                              |
| [File List](../components/content/file-list.md)                                                         | `Root`、`Node`、`Branch`、`Label`、`Children`        | 用原生展开控件的摘要展开嵌套内容。                          |
| [Reference Link](../components/references/reference-link.md)                                            | `Link`                                           | 保留指向授权 URL 的链接。                            |

## 组合展示面板

相同结构可在 React 中运行。使用其支持服务端的内容入口，并通过 `className` 设置样式。如果面板挂载两次，确保根节点的 ID 各不相同。

```tsx
import { Callout, Heading, Reference } from "@docs-sdk-dev/solid/content"

export function RenderNote() {
  return <>
    <Heading.Root depth={2} anchor="rendering">Rendering</Heading.Root>
    <Callout.Root>
      <Callout.Title>Build the publication first</Callout.Title>
      <Callout.Content>
        A native view reads compiled artifacts.
        <Reference.Link href="/framework/hosts/">Choose a Web host</Reference.Link>
      </Callout.Content>
    </Callout.Root>
  </>
}
```

要让 CLI 和语义消费者也能获得这段提示，在 MDX 或 Content API 中声明提示文字和链接，由宿主渲染生成的产物。

A note titled Keep artifact URLs stable reminds readers to use the manifest's Markdown paths.
