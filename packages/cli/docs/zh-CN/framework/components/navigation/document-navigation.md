# Document Navigation

## 交互预览

Code Block is the current page, and Tabs is the next page.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/navigation`     |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { Breadcrumb, Pagination, createNavigationBehavior } from "@docs-sdk-dev/solid/navigation"
import type { PublishedNavigation } from "@docs-sdk-dev/reader"

export function ArticleRoutes(props: { view: PublishedNavigation; documentKey: string }) {
  const state = createNavigationBehavior(props.view, props.documentKey)
  return <>
    <Breadcrumb label="Breadcrumb" state={state} />
    <Pagination label="Adjacent pages" state={state} />
  </>
}
```

## 部件结构

`Navigation` 包含结构部件、可展开的 `Tree`、`Breadcrumb` 和 `Pagination`。现成的组合组件接收解析后的状态或适配器的公开模型，两种适配器都另行提供布局部件。

## 状态、样式和可访问性

为每个导航区域指定明确用途和名称。路径标明当前页，链接标明上一篇或下一篇。即使另一个视图以不同方式分组，规范文档标识仍保持稳定。

## 渲染与投影

面包屑和分页会渲染原生链接。React 和 Next.js 可以向服务端安全的导航入口传入路由链接适配器。

## API 参考

[React 导航 API 声明](../../../reference/api/react-navigation.md)。
