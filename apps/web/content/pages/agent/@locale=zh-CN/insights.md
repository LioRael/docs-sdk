---
description: "根据公开文档的搜索未命中和负面反馈生成维护任务，并复现检索问题。"
---

# 分析文档使用反馈

要排查搜索未命中，又不保存读者的原话，可以给团队已复核的问题分配一个 ID。先根据内容确定哪个章节应该回答问题，再查看排名。问题的格式与[检索评测](/zh-CN/site/search/)一致。

## 统计公开事件 [#count-public-events]

每次公开构建单独创建一个计数器。传入公开发布清单和宿主的[事件通道](/zh-CN/framework/events/)。只有宿主订阅通道或显式调用计数方法，才会产生统计数据。

```ts
import { createDocumentationEvents } from "@docs-sdk-dev/core/events"
import { createDocumentationInsights } from "@docs-sdk-dev/core/insights"
import type { Manifest } from "@docs-sdk-dev/reader"

export function monitor(manifest: Manifest) {
  const questions = [
    {
      id: "restore",
      question: "如何恢复备份？",
      expect: { section: "section:guide/start#restore" },
    },
  ]
  const channel = createDocumentationEvents("client")
  const insights = createDocumentationInsights(manifest, { questions })
  const stop = channel.subscribe(insights.observe)
  return { channel, insights, questions, stop }
}
```

将通道传给公开的搜索或阅读行为，退出时调用 `stop()`。通道会过滤受保护的事件。请勿将私有会话和按请求授权的清单接入计数器。每次未命中都会计入搜索未命中总数。若应用已知失败的任务，还可调用 `insights.miss("restore", { visibility: "public" })` 标记这次未命中。这两项不能相加。计数器会忽略未知的问题 ID。

反馈事件只统计提交次数。公开反馈适配器接收投票后，将布尔结果传给 `insights.feedback(subject, helpful, delivery)`。其中 `subject` 标识已发布的文档及构建修订版。计数器忽略未知文档、过时修订版和受保护的请求，只保留公开的文档版本标识与次数。汇总数据不含读者的私有维度、反馈原文或账号 ID。

对于已知的 Agent 任务，可用 `insights.agentQuestion("restore", delivery)` 统计请求次数，无需保存提示词。教程检查失败时，调用 `insights.stepFailed({ ...subject, section: "restore" }, delivery)` 并传入已发布的章节 ID。未知章节不会生成任务。

## 复核一批数据 [#review-a-batch]

将含有 `snapshot: insights.snapshot()` 和 `dataset: { schemaVersion: 1, questions }` 的 JSON 请求保存为 `insights.json`，放在公开站点之外。在对应构建的项目中运行以下命令。

```sh
docs insights "$(cat insights.json)" --json > review.json
node -p 'JSON.stringify(require("./review.json").dataset)' > regressions.json
docs eval regressions.json
```

查看 `review.json` 的 `tasks`。负面投票会指向具体的文档版本，示例失败则提示在该版本复现。CLI 会用已发布的索引重新检索审核过的问题，并将已标记的未命中、检索失败和来源引用错误收进 `dataset`。空数据集没有可供验证的用例。修复并重新构建后，再次运行非空数据集。复核旧版本的反馈时，首次分析要使用当时的构建。

要找出需要优先补写的 API 文档，请给计数器传入已批准的 `apis` 列表，用 `apiUsed` 统计公开调用，并将 `auditReferenceCoverage` 结果传入 `insights.report({ coverage })`。只有既被使用又确认缺少文档的预期 API 才会生成任务。还可传入公开的 `derivations` 记录，安排[过时版本复核](/zh-CN/site/editions/)。

## 自托管计数器 [#host-the-counters]

[接收端示例](https://github.com/LioRael/docs-sdk/blob/main/examples/insights/src/receiver.ts)对每批汇总数据设有大小限制。由宿主负责授权、来源校验和限流，并限制报告的访问权限。示例将计数器保存在进程内存中。每个上报周期调用一次 `drain()`，每批数据只合并一次。重复合并会重复计数。SDK 不设默认接收地址，也不会自动上传。
