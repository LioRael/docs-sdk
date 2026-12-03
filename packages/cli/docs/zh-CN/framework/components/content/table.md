# Table

## 交互预览

The manifest resolves document identities and the search index finds sections by text.

## 用法和源码

| 宿主       | 导入路径                          |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { Table } from "@docs-sdk-dev/solid/content"

export function ArtifactTable() {
  return <Table.Root>
    <caption>Publication files</caption>
    <Table.Header><Table.Row>
      <Table.HeaderCell scope="col">File</Table.HeaderCell>
      <Table.HeaderCell scope="col">Use</Table.HeaderCell>
    </Table.Row></Table.Header>
    <Table.Body><Table.Row>
      <Table.Cell>manifest.json</Table.Cell><Table.Cell>Resolves document identities.</Table.Cell>
    </Table.Row></Table.Body>
  </Table.Root>
}
```

## 部件结构

`Root` 渲染原生表格。用 `Header` 和 `Body` 容纳 `Row`，再在行内放置 `HeaderCell` 或 `Cell`。可在根节点内直接加入原生 `caption`。

## 状态、样式和可访问性

列标题设置 `scope="col"`，行标题设置 `scope="row"`。窄屏也保留行列语义，数据关系依赖完整表格时允许横向滚动。

## 渲染与投影

React 组件或 Next.js 服务端组件可直接使用静态入口。需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 简单的手写数据可以用 Markdown 表格。记录由生成器负责时，使用语义 Content API。

## API 参考

[React 内容 API 声明](../../../reference/api/react-content.md)
