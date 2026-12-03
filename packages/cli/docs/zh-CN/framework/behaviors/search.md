# 搜索行为

## createSearchStore

从 `@docs-sdk-dev/web/search-behavior` 导入。提供异步的 `search(query, { signal, filters })` 函数。快照包含 `text`、`filters`、`results`、`status` 和 `history`。每个独立界面保留一个 store 实例并订阅操作结果。需要适配器时用 Solid 的 `createSearchBehavior` 或 React 的 `useSearchBehavior`。

Query the live publication and inspect the status sequence, result count, selected route and search history.

| 操作                    | 效果                     |
| --------------------- | ---------------------- |
| `start()`             | 从空闲快照开始运行非空的初始查询       |
| `query(text)`         | 取消上次请求并重新搜索，空文本则恢复空闲   |
| `setFilters(filters)` | 用新筛选条件重跑当前查询           |
| `retry()`             | 用当前的文字和筛选条件重试          |
| `select(hit)`         | 调用选中回调，启用历史记录时保存本次查询   |
| `clearHistory()`      | 移除该实例存储的最近查询           |
| `cancel()`            | 取消待处理请求并回到空闲状态         |
| `destroy()`           | 取消进行中的请求并结束 store 生命周期 |

```ts
import { createSearchStore } from "@docs-sdk-dev/web/search-behavior"
import type { DocsRuntime } from "@docs-sdk-dev/solid"

export function sectionSearch(runtime: DocsRuntime, open: (route: string) => void) {
  return createSearchStore({
    search: (text, { signal }) => runtime.search(text, { limit: 8, signal }),
    select: hit => open(hit.route),
    historyLimit: 5,
  })
}
```

`serverSnapshot()` 提供初始状态，`snapshot()` 提供实时状态。新查询先进入 `loading`，随后进入 `ready` 或 `empty`。传输失败进入 `error`，已取消的请求不会影响下个快照。后端应响应传入的信号，避免完成无用的 I/O。授权和搜索来源范围由后端边界管理。

## sectionSearchResults

传入 Reader 的命中记录，包含路由、标题和可选的章节标题及摘要。映射函数把每条路由首次出现的位置用作命令值，并区分重复命中。`label` 组合页面标题和章节标签，`section` 包含章节路径。即使命令值是合成的，选中时也应导航到命中的原始路由。

## groupSectionSearchResults

传入已经映射的结果，可选传入为每条原始命中分配标签的回调。该函数对连续且同标签的结果分组，保留排名顺序。若希望每种标签只出现一次，宿主可以在分组前排序。省略回调时得到一个无标签分组。

## searchHighlightParts

传入结果文本、搜索查询和可选的语言。将返回的普通片段渲染为文本，匹配片段渲染成原生 `mark` 元素。每个匹配段带有它在原文中的起始偏移。把搜索后端返回的内容按纯文本渲染。

## sectionSearchMessage

传入 store 状态、当前查询和可选的加载、失败及空结果文案。函数默认提供空查询和无结果文案。使用 UI SDK Command 时，在有可访问名称的界面中提供状态消息。完整示例和宿主说明见 [Search](../components/document/search.md)。

## createSearchBehavior

从 `@docs-sdk-dev/solid/search` 导入。它将 store 状态公开为 Solid accessor，在浏览器中开始初始查询。在 Solid 响应式作用域内创建时，会自动调用 `destroy()`。在作用域之外使用时，需要自行清理。

## useSearchBehavior

从 `@docs-sdk-dev/react/search` 导入。它通过 `useSyncExternalStore` 连接 `createSearchStore`，在提交后开始初始查询。Hook 提供当前快照和操作。回调和筛选策略由客户端宿主管理。

## createRuntimeSearchBehavior

在 `DocsProvider` 下使用 `@docs-sdk-dev/solid/search` 的此导出。它会提供发布物的运行时搜索函数，并转发筛选条件和取消信号。可传入 `historyLimit` 或命中项的 `select` 回调等设置。

## useRuntimeSearchBehavior

在 React 运行时提供者下使用 `@docs-sdk-dev/react/search` 的此导出。它封装 React 搜索 Hook，并接入当前发布物的后端。请求的筛选条件和信号会转发到后端。
