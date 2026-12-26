---
description: "用 openDocs 打开固定修订版的发布物，选择语言，仅读取一个小节。"
---

# 读取固定修订版的发布物

用 `@docs-sdk-dev/reader` 的 `openDocs` 打开发布物。核对已安装版本的入口，请参阅[软件包兼容性](/zh-CN/reference/compatibility/)。宿主负责文件读取和 SHA-256。Node 宿主可使用发布目录，以及构建或部署时记录的产物清单修订版。

```ts twoslash
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { openDocs } from "@docs-sdk-dev/reader"

export async function readInstallGuide(directory: string, inventoryRevision: string) {
  const docs = await openDocs({
    revision: inventoryRevision,
    host: {
      readBytes: (path) => readFile(join(directory, path)),
      sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
    },
  })
  const result = await docs
    .withContext({ locale: "zh-CN" })
    .read("get-started/installation", { section: "body" })
  if (result.status === "exact") return result.value.markdown
  throw new Error("Install guide unavailable: " + result.status)
}
```

用 Reader 读取固定修订版发布物中的单个章节时，先用 `openDocs` 打开发布物，再将 `{ section: "body" }` 传给 `read`。需要整页时，省略 `read` 的第二个参数。用 `compose` 可从同一发布物读取多条引用。要在 Node 消费包声明的文档依赖，可通过 [Node 适配器](/zh-CN/reference/api/reader-node/)的 `openPackageDocs` 打开，再根据返回状态处理。

浏览器宿主可以获取字节并通过 Web Crypto 计算哈希。应独立于这些待验证文件确定预期的产物清单修订版。若预期哈希直接从待验证的同一响应取得，便无法据此确认来源。

## 组合阅读列表并检查出处 [#compose-a-reading-list-and-inspect-its-evidence]

下面的脚本针对本手册的发布物运行。在装有独立 Reader 和 TypeScript 运行器的项目中，把它保存为 `inspect.mts`。传入发布后的目录及构建返回的产物清单修订版，即可保证读取自同一次发布。

```ts twoslash
import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { openDocs } from "@docs-sdk-dev/reader"

const [directory, revision] = process.argv.slice(2)
if (!directory || !revision) throw new Error("Usage: inspect.mts <directory> <inventory-revision>")
const docs = await openDocs({
  revision,
  host: {
    readBytes: (path) => readFile(join(directory, path)),
    sha256: (bytes) => createHash("sha256").update(bytes).digest("hex"),
  },
})
const guides = await docs.compose(["sdk/identity", "sdk/reader"])
for (const guide of guides) {
  if (guide.status !== "exact") throw new Error("Guide unavailable: " + guide.status)
  console.log(guide.identity, guide.value.markdown)
}

const exports = await docs.entities("symbol", (_data, id) => id, "reference/reader/")
for (const entry of exports) {
  for (const evidence of entry.provenance ?? []) {
    console.log(entry.id, evidence.source, evidence.range?.start, evidence.revision)
  }
}
```

运行 `npx tsx inspect.mts dist/site <inventory-revision>`。阅读列表保留请求顺序。查询只扫描 Reader 入口的符号，每行给出声明和源修订版。源位置可以说明声明来自哪里。要证明某个示例确实针对该字节运行，还需要单独的运行记录。

## 处理解析结果 [#handle-resolution-outcomes]

可用 `withContext` 限定查询和读取的上下文，无需重开固定数据。`read` 返回 `exact`、`fallback`、`missing`、`unavailable` 或 `ambiguous`。不可用的请求会带上可选版本信息。产品允许回退到其他语言时，可以显式传入回退值或遵循已发布的版本策略，并把回退结果告知读者。

需要先取得已发布的文档条目、标题或确切版本元数据时，使用底层 Reader，按需再加载正文。宿主有自己的界面框架时，可使用发布物的[导航和目录数据](/zh-CN/site/navigation/)。发布物缺少搜索目标时，文本搜索返回空列表。具名事实集合缺失则会返回查询诊断。用 `collection` 读取已整理的事实成员，用 `entities` 按类型和主题做更广的查找。

## 用团队内容填充已发布的插槽 [#compose-overlays]

上游文档定义了插槽，而宿主需要插入另一团队维护的内容时，使用 overlay。例如，分别解析带 `example` 插槽的上游片段和团队沙盒指南，取得两个精确的公开导出结果，再传给 `@docs-sdk-dev/reader/composition` 的 `composePublishedOverlays`。

```ts
import type { ReadDocumentExport } from "@docs-sdk-dev/reader"
import { composePublishedOverlays } from "@docs-sdk-dev/reader/composition"

type Export = Extract<ReadDocumentExport, { status: "exact" }>

export function composePortal(
  upstream: Export,
  sandboxGuide: Export,
  upstreamFactRevision: string,
) {
  const result = composePublishedOverlays({ id: "developer-portal", context: {} }, upstream, [
    {
      owner: "developer-support",
      slot: "example",
      priority: 1,
      upstreamFactRevision,
      content: sandboxGuide,
    },
  ])
  if (result.status === "blocked") throw new Error(JSON.stringify(result.diagnostics))
  return result
}
```

这里的 `upstream` 和 `sandboxGuide` 都是精确的模块导出结果。用审查过的上游片段提供 `upstreamFactRevision`，并将该值与 overlay 一同保存。未选中 overlay 时，插槽会使用上游提供的默认内容。修订版过期、插槽缺失或最高优先级并列时，组合会被阻止。保留返回的回执，将两份发布物和传递依赖写入[文档锁](/zh-CN/sdk/linker/#pin-documentation-dependencies)。
