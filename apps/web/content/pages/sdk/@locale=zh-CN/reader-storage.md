---
description: "通过字节读取和独立修订版，从 Node、离线存储或浏览器读取产物。"
---

# 按产物清单的 SHA-256 摘要固定 Reader

要用固定的产物清单哈希打开 Reader，从 `@docs-sdk-dev/reader` 调用 `openDocs({ revision: inventoryRevision, host })`。传入发布时保存的预期清单 SHA-256；宿主提供 `readBytes` 和 `sha256`。摘要不匹配时，Reader 拒绝打开。发布的产物放在 HTTP 或对象存储中都可以，读取已有版本不用重新发布。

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
        return Array.from(new Uint8Array(digest), (byte) =>
          byte.toString(16).padStart(2, "0"),
        ).join("")
      },
    },
  })
}
```

传入以 `/` 结尾且受信任的目录 URL。跨源时，服务器应允许宿主源读取清单和产物。选择访问权限与目标读者匹配的源，并将凭据留在发布内容之外。通过 Reader 读取，即可沿用它的产物检查。

## 选择适配器 [#select-an-adapter]

[Node 适配器](/zh-CN/reference/api/reader-node/)相对于实际导入方发现软件包模块。[离线 SQLite 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/react)按修订版暂存通过验证的产物，等一个发布物完整后才开放读取。使用数据库或对象存储时，按修订版隔离产物命名空间，并保留已被消费者固定使用的旧修订版。

发布物打开后，可以按 [Reader 指南](/zh-CN/sdk/reader/#compose-a-reading-list-and-inspect-its-evidence)读取或组合文档。在受保护的宿主上，先打开当前请求有权访问的发布视图，再构建导航、生成查询结果或交付 Markdown。

## 编辑草稿并发布修订版 [#edit-drafts]

使用 `ContentStore` 为编辑器保留可编辑历史。`read(id, revision?)` 在省略修订版时读取当前草稿，传入修订版时读取历史内容。`commit` 比较预期修订版并原子写入。仅在创建原本不存在的记录时传入 `null`。

```ts
import { createHash } from "node:crypto"
import { createEditSession, createMemoryContentStore } from "@docs-sdk-dev/core/edit"
import { verifyStoreCapabilities } from "@docs-sdk-dev/core/testing"

const create = () =>
  createMemoryContentStore((text) => createHash("sha256").update(text).digest("hex"))
const store = create()
const base = await store.commit("guide/returns", null, {
  format: "markdown",
  source: "Thirty days.",
})
const session = createEditSession(base, store)
session.apply([{ type: "source.replace", start: 0, end: 6, expected: "Thirty", text: "Sixty" }])
console.log(session.review().diff)
const draft = await session.commit()

const live = await store.release()
await store.publish(live?.revision ?? null, { [draft.id]: draft.revision })
console.log(await verifyStoreCapabilities(create))
```

`apply` 会检查预期的源文本，再更新工作副本。提交前用 `preview` 渲染副本，用 `review` 查看差异。提交遇到过期修订版时仍可保留工作副本，与最新草稿比较。只有支持多文档原子写入的适配器才能用 `commitBatch`。

`PublicationStore` 增加线上发布版指针。发布时比较预期线上修订版及所选草稿的修订版，然后只公开选中的文档。修改草稿不会自动公开。用 `readPublished(id, release)` 读取固定的历史发布版，用 `createPublishedView` 提供宿主已授权的文档集，用 `rollback` 移动线上指针而保留草稿。

## 验证存储适配器 [#verify-store-adapter]

为 `verifyStoreCapabilities` 提供一个工厂，每次返回空的可丢弃存储。它检查草稿冲突和历史读取，并在适配器提供相应能力时测试原子批处理和发布行为。由测试夹具的维护方负责清理存储。内存适配器适合测试和原型。为持久存储运行相同检查，并在宿主中验证重启恢复。[编辑器示例](https://github.com/LioRael/docs-sdk/tree/main/examples/editor)
