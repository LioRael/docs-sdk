# Cards

## 交互预览

Choose Code Block for one file or Tabs for alternative instructions.

## 用法和源码

| 宿主       | 导入路径                          |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Cards } from "@docs-sdk-dev/solid/content"

export function Related() {
  return <Cards.Root>
    <Cards.Item><Cards.Link href="/framework/hosts/">Choose a Web host</Cards.Link></Cards.Item>
  </Cards.Root>
}
```

## 部件结构

`Root` 为列表，`Item` 为列表项，`Link` 渲染实际链接。原生适配器中的各部件接受相应的元素属性。

## 状态、样式和可访问性

链接文字应说明目标，保留原生焦点指示。让可操作的标题位于链接内。多项内容需要对齐时，在列表上使用 CSS Grid。

## 渲染与投影

React 组件或 Next.js 服务端组件可直接使用静态入口。需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 用 `<Cards>` 和 `<Card>` 编写时，Markdown 会保留链接及相关文字。

## API 参考

[React 内容 API 声明](../../../reference/api/react-content.md)
