# 文档部件

将当前文档标识交给 `@docs-sdk-dev/solid/document`，并由 `DocsProvider` 提供发布物运行时。

| 部件                    | 用途                               |
| --------------------- | -------------------------------- |
| `Document.Root`       | 建立正文作用域。绑定宿主时传入标识，也可提供锚点前缀和后备内容。 |
| `Title`、`Description` | 按适合宿主的标题层级渲染标题，并显示已有的描述。         |
| `Content`、`Section`   | 渲染规范内容，或按稳定 ID 读取章节。             |
| `Metadata`            | 展示元数据，默认渲染不适合时可替换值渲染器。           |
| `Source`              | 查看文档或章节的出处，定位来源。                 |
| `LastUpdated`         | 显示可用的最后更新时间。                     |
| `EditLink`            | 根据宿主的 URL 映射提供编辑地址。              |
| `Outline`             | 在带名称的导航区域中渲染所选的标题或章节目录。          |

## 渲染文档

```tsx
import { Document } from "@docs-sdk-dev/solid/document"
import type { Identity } from "@docs-sdk-dev/reader"

export function CustomArticle({ identity }: { identity: Identity }) {
  return (
    <Document.Root identity={identity}>
      <Document.Title />
      <Document.Description />
      <Document.Content />
    </Document.Root>
  )
}
```

从受信任的发布物解析文档。保持加载器在服务端模块内。

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

自定义内容渲染器应保留发布产物中的片段 ID。如果再次嵌入同一文档的片段，使用实例专属的锚点前缀。原有的发布路由和标识继续解析到规范输出。
