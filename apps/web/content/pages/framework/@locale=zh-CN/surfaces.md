---
dimensions: { locale: zh-CN }
description: "在现有应用中渲染完整页面、嵌入文档、侧栏、对话框或独立章节。"
---

# 文档展示形态

用展示组件将文档放入现有应用。同一文档出现在页面、侧栏或对话框时，保留相同的文档身份与版本。

## 使用现成组件

<ContextContent>
<When framework="solid">

```tsx
import { DocsProvider, type DocsRuntime } from "@docs-sdk-dev/solid"
import { DocsEmbed, DocsPage } from "@docs-sdk-dev/solid/experience"

export function Help({ runtime }: { runtime: DocsRuntime }) {
  return (
    <DocsProvider runtime={runtime}>
      <DocsPage identity={{ scope: "guide", id: "setup" }} />
      <DocsEmbed identity={{ scope: "api", id: "auth" }} section="api-key" />
    </DocsProvider>
  )
}
```

</When>
<When framework="react">

```tsx
"use client"

import { DocsProvider } from "@docs-sdk-dev/react/client"
import type { DocsRuntime } from "@docs-sdk-dev/web/runtime"
import { DocsEmbed, DocsPage } from "@docs-sdk-dev/react/experience"

export function Help({ runtime }: { runtime: DocsRuntime }) {
  return (
    <DocsProvider runtime={runtime}>
      <DocsPage identity={{ scope: "guide", id: "setup" }} />
      <DocsEmbed identity={{ scope: "api", id: "auth" }} section="api-key" />
    </DocsProvider>
  )
}
```

</When>
</ContextContent>

<ContextContent>
<When framework="react" integration="next">

在服务端组件中解析页面，再把它传给 `@docs-sdk-dev/react/server` 的 `DocsPage`。

</When>
</ContextContent>

| 组件         | 使用场景                                               |
| ------------ | ------------------------------------------------------ |
| `DocsPage`   | 应用拥有的文档路由，组合主题、文档、导航、目录和搜索。 |
| `DocsPanel`  | 现有应用布局中的侧栏。                                 |
| `DocsDialog` | 由应用控件打开的对话框，需要指定标题。                 |
| `DocsEmbed`  | 内嵌文档或单个章节。                                   |

侧栏、对话框和内嵌文档的导航默认留在各自实例内。通过运行时路由适配器将文档跳转交给应用，也可以用 `onNavigate` 返回 `true` 接管某次跳转。每个嵌入实例会生成独立的锚点前缀。完整页面使用文档的规范片段。显式传入 `anchorPrefix` 时，确保它在宿主页面内唯一。

运行时提供编译文档时，组件渲染语义 HTML。使用可移植 Reader 时，组件读取 Markdown 并保留标题锚点。通过 `content.registry` 激活已注册的交互组件。使用默认页面布局时，导入对应框架的 `ui-sdk-layout.css`。自定义主题可以提供 `EmbeddedLayout`。

用 `reading` 启用阅读进度和宿主提供的偏好控件，用 `persistence` 按策略共享偏好。嵌入实例可通过 `urlSync` 将 Context 同步到 URL。

## 组合部件或使用无头行为

应用需要自行排列标题、描述、正文和目录时，使用[文档部件](/zh-CN/framework/content-primitives/)和[自定义布局](/zh-CN/framework/custom-layout/)。完全自定义的组件可以通过[应用或运行时](/zh-CN/framework/application/)解析同一份文档，并使用[无头行为](/zh-CN/framework/behaviors/)提供搜索、导航与阅读控件。
