---
description: "通过显式启用的类型化事件通道，观察文档操作与发布结果。"
---

# 文档事件

通过扩展启用构建观察器。处理函数接收带有版本的事件和取消信号。下面的扩展在发布成功后记录构建及产物清单的版本。

```ts
import { defineExtension } from "@docs-sdk-dev/core/extensions"

export default defineExtension({
  id: "local/receipt",
  version: "1.0.0",
  events: {
    "publication.completed": async ({ data }, signal) => {
      if (!signal.aborted) console.error(data.buildRevision, data.inventoryRevision)
    },
  },
})
```

将构建处理函数放在受信任的 `.extension.ts` 文件中。项目配置加载后才开始触发构建事件。发布完成事件在封存版本激活后发出。订阅 `document.changed` 可将公开文档版本与上一份已验证发布物对比。初次构建和启用访问控制的构建不会发送文档变更事件。构建完成事件还会等待构建缓存保存。处理函数失败不会阻止发布或其他处理函数。转发事件时应尽快返回并处理取消信号。

## 连接客户端或服务端 [#connect-a-client-or-server]

在宿主自己的生命周期内创建通道。用 `subscribe` 注册接收端与可选过滤器，用 `use` 按事件名称注册处理函数。返回的函数会取消订阅，并向尚在运行的处理函数传递取消信号。

```ts
import { createDocumentationEvents } from "@docs-sdk-dev/core/events"

const channel = createDocumentationEvents("client")
const unsubscribe = channel.subscribe(
  (event) => console.log(event.name),
  (event) => event.name === "document.read",
)

const documentVisit = {}
await channel.emit(
  "document.read",
  { subject: { document: "document:guide/start", revision: "r1" } },
  { visibility: "public", once: { scope: documentVisit, key: "guide/start" } },
)
```

在 hydration 和增量挂载期间使用同一个访问范围，在导航完成后新建范围。Web Foundation 的 `documentationReading` 可以发出页面访问事件，并接收现有目录观察器识别到的章节 ID。框架搜索视图和反馈行为都接受可选的 `events` 绑定。搜索事件省略搜索词，反馈事件省略提交内容。宿主知道公开文档版本时，可以为搜索结果附上文档标识。

构建扩展运行在受信任的构建进程中。客户端和服务端分别在其宿主中显式建立订阅。Site 主题插件可以从配套的客户端入口导出 `documentationEvents(root, signal)`。返回公开的事件绑定和事件主体解析函数，即可观察已完成的产品切换与成功的代码、页面复制。复制事件包含格式，省略剪贴板内容。Site 会为按请求鉴权的页面停用这些绑定。框架宿主可通过 `onCopied` 观察成功的 `CopyButton` 操作。

为本地或远程 MCP 服务传入公开的 `events` 绑定，可以接收成功的阅读与检索事件。检索事件携带发布版本，不包含查询或结果。受访问控制的 HTTP MCP 按请求隔离。

为共享 Island 宿主传入 `exampleEvents`，可以观察示例激活与挂载结果。项目执行 `docs verify-examples --allow-execute` 时，也可以通过扩展订阅构建阶段的 `example.run` 和 `example.failed`。验证只在公开项目中发送示例标识。

文档的语义标识和上下文可公开时，传入现有的标识和上下文。受保护事件不会发送。若一次认证搜索可能混合公开与受保护结果，请将整个查询标记为受保护。公开接收端应避免接收会话派生的维度。

Docs SDK 提供本地分发。宿主自行实现并注册接收端后，才会运行对应的外部集成。 [事件 API](/zh-CN/reference/api/core-events/)
