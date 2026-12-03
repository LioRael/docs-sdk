# Search

## 交互预览

Search loads the published index and finds sections matching the reader's query.

## 用法和源码

| 宿主       | 导入路径                                 |
| -------- | ------------------------------------ |
| Solid 2  | `@docs-sdk-dev/solid/search`         |
| React 19 | `@docs-sdk-dev/react/content/client` |

```tsx
import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import type { DocsRuntime } from "@docs-sdk-dev/solid"

export function GuideSearch(props: { runtime: DocsRuntime; navigate(route: string): void }) {
  return <SectionSearch
    label="Search documentation"
    search={(query, signal) => props.runtime.search(query, { signal, limit: 6 })}
    navigate={props.navigate}
  />
}
```

预览在本站已发布的章节索引中搜索。输入查询后按向下键和 Enter 可打开结果。

## 部件结构

`SectionSearch` 渲染带结果插槽的内联命令界面。`Search` 提供 Command 和 Dialog 部件，用于自定义界面框架。React 还提供已组合的 `SearchDialog`。

## 状态、样式和可访问性

给输入框或对话框命名，区分状态和结果，并向搜索后端传入请求的取消信号。准确显示加载、无结果和失败状态。文章标题不够明确时，显示章节路径。

## 渲染与投影

在 Next.js 中，在带有 `"use client"` 的客户端组件内组合这些 React 部件。服务端传入的数据须可序列化，处理器和控制器则在客户端模块创建。 自定义界面要保留目标的浏览器链接。搜索结果使用解析后的路由和章节片段进行导航。

## API 参考

[React 搜索 API 声明](../../../reference/api/react-search.md)。[搜索行为](../../behaviors/search.md)。
