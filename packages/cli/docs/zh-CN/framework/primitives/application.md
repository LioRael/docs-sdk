# 应用部件

当路由和布局由应用管理时，可组合应用部件。使用与默认宿主相同的发布导航和授权契约。

| 系列                                                                                 | 部件及绑定                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Document Navigation](../components/navigation/document-navigation.md) | `Navigation.Root`、`Tree`、`Node`、`Group`、`Trigger`、`Icon`、`Label`、`Item`、`Children`、`Indicator`、`Breadcrumb`、`Pagination`。                                                                                                                 |
| [Navigation Tree](../components/navigation/navigation-tree.md)         | UI SDK 树使用基于导航位置的模型。React 还导出 `NavigationTreeParts`，用于自定义条目和分组布局。                                                                                                                                                                         |
| [Outline](../components/navigation/outline.md)                         | `Root`、`List`、`Item`、`Label`、`Indicator`，可绑定正文区域内的当前位置。                                                                                                                                                                                   |
| [Search](../components/document/search.md)                             | `Root` 以及命令列表的 `Input`、`Results`、`Item`、`Group`、`GroupLabel`、`Empty`、`Status`。对话框部件包括 `Dialog`、`DialogContent`、`DialogTitle`、`DialogClose`、`DialogBackdrop`、`Trigger` 和 `Shortcut`。按需加入 `Filters`、`Loading`、`Error`、`History` 和 `Footer`。 |
| [Reading](../components/reading/reading-progress.md)                   | `Reading.Progress`、`Mode` 和 `Preference` 分别接入滚动测量或已声明的上下文偏好。                                                                                                                                                                              |
| [Feedback](../components/reading/feedback.md)                          | `Feedback.Root`、`Trigger`、`Status` 共用宿主授权的反馈行为。                                                                                                                                                                                           |
| [Dimension Picker](../components/navigation/dimension-picker.md)       | `Dimension.Select`、对应的 Select 部件及绑定，用于选择版本或获授权的上下文键。                                                                                                                                                                                      |

## 绑定独立的搜索界面

原生 `Search.Root` 使用 UI SDK Command。由外部 store 管理搜索和查询结果时，绑定其 `behavior`。保留焦点分组、可访问标签和每个条目的标识。同一路由有多条命中结果时，使用 `@docs-sdk-dev/web/search-behavior` 的结果格式化函数。

```tsx react
"use client"

import { Search } from "@docs-sdk-dev/react/search"

export function Topics(props: { open(path: string): void }) {
  return <Search.Root>
    <Search.Input aria-label="Find a topic" />
    <Search.Results>
      <Search.Item value="/framework/hosts/" onSelect={() => props.open("/framework/hosts/")}>
        Choose a Web host
      </Search.Item>
    </Search.Results>
    <Search.Empty>No matching topics</Search.Empty>
  </Search.Root>
}
```

如果用模态窗口包裹搜索，把对话框部件放在 Command 周围，提供标题和关闭操作，并验证关闭后焦点回到触发器。Next.js 可以在服务端渲染其余布局，只把搜索界面放入客户端边界。

Search loads the published index and finds sections matching the reader's query.
