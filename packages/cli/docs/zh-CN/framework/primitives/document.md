# 文档部件

`@docs-sdk-dev/solid/document` 使用 `DocsProvider` 提供的 Reader 作用域。React 服务端入口 `@docs-sdk-dev/react/document` 接受已编译的文档数据，客户端入口 `@docs-sdk-dev/react/document/client` 将标识绑定到运行时。Next.js 的 App Router 页面若从编译后的发布物组合内容，请使用服务端入口。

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

## 使用服务端组件

```tsx react
import { Document } from "@docs-sdk-dev/react/document"
import type { Document as CompiledDocument } from "@docs-sdk-dev/core"

export function CustomArticle({ document }: { document: CompiledDocument }) {
  return <Document.Root>
    <Document.Title document={document} />
    <Document.Description document={document} />
    <Document.Content document={document} />
  </Document.Root>
}
```

从受信任的服务端发布物获取已编译的文档。静态部件接收显式传入的文档属性。客户端绑定的文档可在路由变化后更新，并提供解析状态。加载器留在服务端模块。

The example resolves the Compose content primitives guide and renders its title, body excerpt and outline.

自定义内容渲染器应保留发布产物中的片段 ID。如果再次嵌入同一文档的片段，使用实例专属的锚点前缀。原有的发布路由和标识继续解析到规范输出。
