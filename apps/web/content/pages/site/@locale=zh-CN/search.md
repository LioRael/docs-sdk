---
translatedFrom: "ebcffcbffba1d4e6bd69108cb5ba9617c02d07d9943babb67e0f49d500519410"
description: "根据读者的实际问题调整标题和描述，并评估检索效果。"
---

# 帮助读者找到答案

搜索会索引已发布的章节。读者可以打开站点搜索，用熟悉的词查询，再从结果跳到对应标题。命令行也可以直接搜索发布物。

```sh
docs build
docs search "restore a backup" --limit 5
docs context "Which checksum should I verify?"
```

第二条命令可以检查结果排序，第三条会返回适合回答问题的上下文及其出处。如果没搜到相关结果，先核对页面的标题、描述和首段。例如，一篇题为「运维」的文章若全文都没有提到「恢复备份」，搜索就很难判断它与这个问题相关。

## 添加检索回归用例

把问题和预期的章节 ID 写到 `content/evals/retrieval.json` 中。选择构建后确实回答了问题的章节。构建后运行 `docs eval`，检查召回率、排名和引用。如果答案因语言或版本而异，请指定对应的上下文。

这项评估验证的是发布物的检索效果。要验证 Agent 能否安装 SDK 并修改真实项目，需要另行执行任务并构建项目。

## 配置搜索索引

如果长代码片段里的词经常抢占更相关章节的排名，可以在 Site 配置中设置 `site.searchCode: "exclude"`。发布前重新构建，并评估包含具体报错、选项或符号的问题。如果读者需要靠某个短语找到页面，请把它也写进说明文字。

结果带有文档标识和锚点。Site 会解析已发布的版本，也可以按导航位置筛选。导航位置影响能在哪里搜到结果，链接仍然指向已发布的版本。如果应用自己提供路由映射或后端，可以使用自定义的 [Framework 搜索界面](/zh-CN/framework/hosts/#share-a-theme-across-hosts)。在私有应用中，应只返回该请求有权访问的文档。

## 接入外部搜索

原生搜索从已发布的章节索引读取，支持离线使用。独立 Site 的静态搜索仍按需加载索引。应用服务端可以使用 Reader 的 `docs.retrieve()` 委托排序，返回同一份本地章节数据与引用。原有 `docs.search()` 继续为框架的搜索组件提供平铺的结果列表。

先从公开发布产物读取要索引的内容。将保留的 `artifacts.json` SHA-256 和提供文件读取、哈希计算的宿主传给 `openPublicSearchCorpus`。

```ts
import { createMeilisearchPublisher } from "@docs-sdk-dev/node/meilisearch"
import { openPublicSearchCorpus } from "@docs-sdk-dev/reader/retrieval"

import type { PublicationHost } from "@docs-sdk-dev/reader"

export async function publishSearchIndex(inventoryRevision: string, host: PublicationHost) {
  const corpus = await openPublicSearchCorpus(inventoryRevision, host)
  const publisher = createMeilisearchPublisher({
    endpoint: process.env.MEILI_ENDPOINT!,
    apiKey: process.env.MEILI_PUBLISH_KEY!,
    namespace: "handbook",
  })
  await publisher.publish(corpus)
}
```

查询服务端使用只读搜索密钥。Framework 应用可通过 `createDocsRuntime({ reader: docs })` 复用同一个 Reader。Ask AI 也可以读取该 Reader 的检索结果，并调用应用提供的模型回调。

```ts
import { meilisearch } from "@docs-sdk-dev/node/meilisearch"
import { openDocs, type PublicationHost } from "@docs-sdk-dev/reader"
import { defineSearch } from "@docs-sdk-dev/reader/retrieval"

export async function search(request: Request, inventoryRevision: string, host: PublicationHost) {
  const docs = await openDocs({
    revision: inventoryRevision,
    host,
    publicSearch: defineSearch({
      adapter: meilisearch({
        endpoint: process.env.MEILI_ENDPOINT!,
        apiKey: process.env.MEILI_SEARCH_KEY!,
        namespace: "handbook",
      }),
      timeoutMs: 1500,
      fallback: "native",
    }),
  })

  return docs.retrieve("restore a backup", {
    context: { locale: "zh-CN" },
    limit: 5,
    signal: request.signal,
  })
}
```

自定义适配器实现 `SearchAdapter.query`，按顺序返回章节版本 ID，并可附上分数。宿主在本地索引中解析 ID，按文档和版本筛选后补全标题、摘要、路径与证据。适配器收到查询文本、修订版本、分页参数和取消信号。响应中的排名按筛选后的顺序计算，引用绑定构建修订。宿主持有已校验的产物清单 SHA 时，响应一并返回该值，搜索服务也用它选择索引。分数可在同一种排序引擎内比较。候选扫描达到上限时，结果可能少于请求条数。

外部服务只接收公开索引。受请求权限控制的 Site 与 HTTP MCP 使用筛选后的本地索引。发布密钥留在发布宿主，查询服务只使用查询密钥。启用外部服务后，公开搜索请求的查询文本将发送给该服务。

Meilisearch 为每个产物清单修订版本建立独立索引。索引任务完成后再切换读者使用的修订版本。旧版本仍可部署时保留其索引，退出使用后调用 `publisher.retire(previousInventoryRevision)`。同一修订版本可安全地重新索引。适配器超时或失败时默认回退到本地 BM25，需要将错误交给宿主时使用 `fallback: "error"`。
