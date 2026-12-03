# Navigation Tree

## 交互预览

The example tree has a Framework branch and links to Code Block and Tabs.

## 用法和源码

| 宿主       | 导入路径                                  |
| -------- | ------------------------------------- |
| Solid 2  | `@docs-sdk-dev/solid/navigation-tree` |
| React 19 | `@docs-sdk-dev/react/navigation-tree` |

```tsx
import { InteractiveNavigationTree } from "@docs-sdk-dev/solid/navigation-tree"
import type { PublishedNavigation } from "@docs-sdk-dev/reader"

export function Sidebar(props: { view: PublishedNavigation; documentKey: string }) {
  return <InteractiveNavigationTree
    view={props.view}
    documentKey={props.documentKey}
    label="Documentation"
  />
}
```

## 部件结构

`InteractiveNavigationTree` 接受已解析的状态、显式 `view` 和 `documentKey`，或来自 `navigation` 的具名视图。React 还提供 `NavigationTreeParts` 和 `useNavigationTreeModel`。两个适配器均提供用于展开式导航的 `Navigation.Tree`。

## 状态、样式和可访问性

UI SDK 树支持方向键、键入匹配、展开和键盘焦点。根据稳定的文档标识和导航位置解析当前页。软导航需要保留重复的导航位置时，提供 `navigate(route, placement)`，并为修饰键点击和辅助键点击保留原生链接。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 展开式导航使用原生链接和 details，交互树无法挂载时也保留可用的导航。

## API 参考

[导航行为](../../behaviors/navigation.md#createnavigationbehavior)。
