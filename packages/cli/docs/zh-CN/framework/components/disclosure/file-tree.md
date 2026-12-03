# File Tree

## 交互预览

Expand the content branch or reveal guide.mdx. Activating the file displays its name.

## 用法和源码

| 宿主       | 导入路径                                      |
| -------- | ----------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/content/interactive` |
| React 19 | `@docs-sdk-dev/react/content/client`      |

```tsx
import { FileTree, createFileTreeBehavior } from "@docs-sdk-dev/solid/content/interactive"

export function Files() {
  const tree = createFileTreeBehavior()
  return <FileTree.Root
    aria-label="Example source files"
    items={[{ value: "content", label: "content", children: [{ value: "guide", label: "guide.mdx" }] }]}
    controller={tree}
  />
}
```

## 部件结构

`Root` 从 `items` 接收嵌套数据。自定义结构时，为每个分支组合 `Node`、`Label`、`Indicator` 和 `Children`。`createFileTreeBehavior` 创建对应的 UI SDK 树控制器。

## 状态、样式和可访问性

右键展开分支，左键关闭或返回父级，上下键在可见节点间移动。选中和 `onAction` 是独立操作。若 `reveal(value)` 需要找到折叠的后代，请给控制器提供完整层级。通过 `Label` 设置行样式，避免样式覆盖其子项。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 交互不可用时，使用编写的文件树投影或原生 [File List](../content/file-list.md)。

## API 参考

[React 交互内容 API 声明](../../../reference/api/react-content-client.md)
