# Search

## 交互预览

Search loads the published index and finds sections matching the reader's query.

## 用法和源码

```tsx
import { SectionSearch } from "@docs-sdk-dev/solid/search-ui"
import type { DocsRuntime } from "@docs-sdk-dev/solid"

export function GuideSearch(props: { runtime: DocsRuntime; navigate(route: string): void }) {
  return (
    <SectionSearch
      label="Search documentation"
      search={(query, signal) => props.runtime.search(query, { signal, limit: 6 })}
      navigate={props.navigate}
    />
  )
}
```

预览在本站已发布的章节索引中搜索。输入查询后按向下键和 Enter 可打开结果。

## 部件结构

`SectionSearch` 渲染带结果插槽的内联命令界面。`Search` 提供 Command 和 Dialog 部件，用于自定义界面框架。Solid 和 React 的 `/search-dialog` 入口都提供组合好的 `SearchDialog`，支持键盘快捷键、焦点管理和章节结果。传入返回章节命中数组的 JSON `endpoint`，或者传入 `(query, signal) => runtime.search(query, { signal })` 这样的 `search` 回调。通过 `navigate` 接入应用路由。

## 状态、样式和可访问性

给输入框或对话框命名，区分状态和结果，并向搜索后端传入请求的取消信号。准确显示加载、无结果和失败状态。文章标题不够明确时，显示章节路径。

## 渲染与投影

将结果路由（包括章节片段）传给宿主路由器。在结果页面或独立渲染的搜索结果列表中，使用普通链接，以便复制地址或在新标签页打开。

## API 参考

[`@docs-sdk-dev/solid/search-ui`](../../../reference/api/solid-search-ui.md) · [Solid SearchDialog](../../../reference/api/solid-search-dialog.md)

[搜索行为](../../behaviors/search.md)。
