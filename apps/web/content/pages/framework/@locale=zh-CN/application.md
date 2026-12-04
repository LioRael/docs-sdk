---
dimensions: { locale: zh-CN }
description: "在请求作用域内打开发布产物，用 Framework 运行时按需读取文档。"
---

# 应用和请求作用域

宿主需要选择发布产物、应用访问策略，或接入路由、持久化或文档事件时，创建应用。只有一个视图的静态或嵌入式读者可以直接使用[运行时](/zh-CN/framework/rendering/)。

| 作用域   | 所有职责                                                       |
| -------- | -------------------------------------------------------------- |
| 应用     | 发布来源和宿主策略。重新打开来源会选择新的构建版本。           |
| 请求     | 已授权的发布视图、源自会话的上下文和偏好、固定构建版本和取消。 |
| 运行时   | 文档和搜索解析、资源读取、预取与缓存生命周期。                 |
| 文档实例 | 目标文档与章节、锚点、目录、滚动和岛组件生命周期。             |

```ts
import { createDocs } from "@docs-sdk-dev/web/application"
import type { RuntimeReader } from "@docs-sdk-dev/web/runtime"

export function documentHandler(
  openPublicPublication: () => Promise<RuntimeReader>,
  authorizePublication: (
    request: Request,
    publicView: RuntimeReader,
  ) => Promise<RuntimeReader | null>,
) {
  const docs = createDocs({
    publication: openPublicPublication,
    host: {
      async access(request, publicView) {
        const view = await authorizePublication(request, publicView)
        return view && { publication: view }
      },
    },
  })

  return async (request: Request) => {
    const scope = await docs.forRequest(request)
    try {
      const page = scope.resolvePage({ identity: { scope: "guide", id: "install" } })
      if (page.status === "exact" || page.status === "fallback") {
        // 在当前请求中渲染标题和选中的章节。
        return { title: page.document.title, section: await page.read("requirements") }
      }
      return { status: page.status }
    } finally {
      scope.dispose()
    }
  }
}
```

示例中的 `openPublicPublication` 和 `authorizePublication` 由宿主提供。访问钩子返回已按当前请求过滤的视图，或返回 `null` 拒绝访问。用同一构建版本生成公开和已过滤的视图。每个请求分别创建作用域，并在请求范围内使用对应运行时。调用 `docs.open()` 可以打开无需请求的公开作用域。

## 按视图所需读取

解析使用清单元数据。正文到达前，可以用 `document.title` 和 `metadata` 渲染标题和浏览器元数据。用 `page.read()` 读取可移植 Markdown，用 `page.read(section, { heading })` 读取小节。需要编译后的内容时，调用 `page.loadCompiledDocument()`。用 `page.capabilities` 查询文档提供的格式和资源。宿主支持原生视图时，可以检查 `page.hasNativeView()`，并由提供视图的宿主负责渲染。

通过 `page.toJSON()` 取得客户端所需的可序列化元数据。将请求读取函数和发布传输留在服务端。用 `runtime.prefetch` 预取已知目标，目标可能变化时传入取消信号。某次读取失败时可以重试。作用域保持固定版本，宿主销毁并重新打开作用域后才会切换版本。
