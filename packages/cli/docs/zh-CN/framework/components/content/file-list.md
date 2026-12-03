# File List

## 交互预览

Open the content directory to see its source file.

## 用法和源码

| 宿主       | 导入路径                          |
| -------- | ----------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content` |
| React 19 | `@docs-sdk-dev/react/content` |

```tsx
import { FileList } from "@docs-sdk-dev/solid/content"

export function GuideFolder() {
  return <FileList.Root><FileList.Node>
    <FileList.Branch open>
      <FileList.Label>content</FileList.Label>
      <FileList.Children><FileList.Node>guide.mdx</FileList.Node></FileList.Children>
    </FileList.Branch>
  </FileList.Node></FileList.Root>
}
```

## 部件结构

`Root` 和 `Children` 都是列表。每个列表项使用 `Node`，再将 `Label`（summary）及子项放入 `Branch`（details）。

## 状态、样式和可访问性

分支的打开状态由浏览器管理。读者需要立即检查某个目录时，为分支设置 `open`。原生 summary 支持键盘激活。需要移动焦点、键入匹配、选择或控制器操作时，使用 [File Tree](../disclosure/file-tree.md)。

## 渲染与投影

React 组件或 Next.js 服务端组件可直接使用静态入口。需要让 Markdown、检索和可移植 Reader 输出也能读取相同材料时，请编写对应的语义内容。 用 `<Files>`、`<Folder>` 和 `<File>` 编写，也能在 Markdown 中列出目录树。

## API 参考

[React 内容 API 声明](../../../reference/api/react-content.md)
