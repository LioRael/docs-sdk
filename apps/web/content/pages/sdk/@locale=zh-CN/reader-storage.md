---
translatedFrom: "65d4d9f180ca3285de8a89f845b8f3bbaba522355e05cc913d7cf8eb9a9716a1"
description: "通过字节读取和独立修订版，从 Node、离线存储或浏览器读取产物。"
---

# 从其他宿主打开 Reader

固定修订版的 Reader 需要能完成两件事：按产物路径读取字节，并计算 SHA-256。发布时保留预期的产物清单摘要。随后用它打开指定修订版，摘要不匹配即验证失败。

## 通过 HTTP 提供产物 [#serve-over-http]

```ts
import { openDocs } from "@docs-sdk-dev/reader"

export function openMirror(baseUrl: URL, inventoryRevision: string) {
  return openDocs({
    revision: inventoryRevision,
    host: {
      async readBytes(path) {
        const response = await fetch(new URL(path, baseUrl), { redirect: "error" })
        if (!response.ok) throw new Error("Artifact request failed: " + response.status)
        return new Uint8Array(await response.arrayBuffer())
      },
      async sha256(bytes) {
        const digest = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes))
        return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
      },
    },
  })
}
```

传入以 `/` 结尾且受信任的目录 URL。跨源时，服务器应允许宿主源读取清单和产物。选择访问权限与目标读者匹配的源，并将凭据留在发布内容之外。通过 Reader 读取，即可沿用它的产物检查。

## 选择适配器 [#select-an-adapter]

[Node 适配器](/zh-CN/reference/api/reader-node/)相对于实际导入方发现软件包模块。[离线 SQLite 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/react)按修订版暂存通过验证的产物，等一个发布物完整后才开放读取。使用数据库或对象存储时，按修订版隔离产物命名空间，并保留已被消费者固定使用的旧修订版。

发布物打开后，可以按 [Reader 指南](/zh-CN/sdk/reader/#compose-a-reading-list-and-inspect-its-evidence)读取或组合文档。在受保护的宿主上，先打开当前请求有权访问的发布视图，再构建导航、生成查询结果或交付 Markdown。
