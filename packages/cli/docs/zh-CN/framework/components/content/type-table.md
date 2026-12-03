# Type Table

## 交互预览

The signal option accepts an AbortSignal.

## 用法和源码

| 宿主       | 导入路径                          |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```mdx
<TypeTable type={{
  signal: { type: "AbortSignal", description: "Cancels a pending request." },
  query: { type: "string", required: true, description: "Search terms passed to the backend." }
}} />
```

## 部件结构

`TypeTable` 提供 `Table` 的六个部件，接受标准表格标记。编写组件 `<TypeTable>` 则单独接受一个字面量对象。

## 状态、样式和可访问性

字段描述应说明其作用。一页包含多张表时，为原生表格提供表题。必填、默认值和允许值依据实际 API 声明展示。

## 渲染与投影

React 组件或 Next.js 服务端组件可直接使用静态入口。需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 编写的类型表发布为文本单元格，原生别名则渲染调用方提供的行。

## API 参考

[MDX 语法](../../../reference/syntax.md)。[React 内容 API 声明](../../../reference/api/react-content.md)
