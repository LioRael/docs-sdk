---
description: "根据已安装依赖解析文档，检查接入缺口并比较升级前后的锁定记录。"
---

# 用 Linker 解析已安装的文档

Linker 可以为已安装的软件选择使用指南。接入方案要指定意图、指南导出，以及它要求的软件包版本和导出。使用方决定允许哪些提供者提供方案。

```ts
import { resolveIntegration } from "@docs-sdk-dev/linker"

export async function findSetup(fromDirectory: string) {
  const result = await resolveIntegration(fromDirectory, "configure-usb-backups", {
    providers: ["@acme/backup-guide"],
    context: { locale: "en" },
  })
  if (result.status === "exact") {
    return { markdown: result.guide.value.markdown, lock: result.lock }
  }
  if (result.status === "ambiguous") {
    throw new Error(
      "Choose a guide from " + result.candidates.map((item) => item.provider).join(", "),
    )
  }
  throw new Error(result.gaps.map((gap) => gap.package + ": " + gap.reason).join("\n"))
}
```

示例中的 `@acme/backup-guide` 代表已安装的提供者，它通过清单中的 `docsSdkIntegrations` 声明支持该意图。请从实际导入软件的包所在目录运行。同一仓库中的两个应用可能会按不同的已安装版本解析同一方案。

## 发布文档接口 [#publish-an-interface]

通过[文档模块](/zh-CN/sdk/publication/)命名公开的页面、章节或事实导出。软件清单指向随包内嵌、配套包分发或远程托管的文档。导入可以约束包版本和具名导出。工作区挂载可为导入文档增加本地位置，同时保留源文档的发布标识并记录已选修订版。

将软件安装记录与发布物固定记录一同保留。读取远程数据时，授予明确的基准 URL 并验证已发布的产物清单。发现一个提供者本身不会授予远程读取权限。

## 比较升级前后 [#compare-an-upgrade]

用 `compareIntegrationLocks(previous, candidate)` 检查选中的方案会发生哪些变化。可调用 `@docs-sdk-dev/linker/upgrade` 的 `reviewDocumentationUpgrade`，显式提供升级前后的使用方目录、软件版本和产物清单摘要，以检查导出、事实变化及文档影响。适用时也提供请求上下文、迁移说明或示例导出。

即便请求的语言仍可用，被移除的其他版本也可能成为升级检查项。基准与候选安装应分别保留到复核完成。如果结果含版本冲突、导出缺失或方案歧义，请先核对这些问题，再更新本地固定记录。

## 固定文档依赖 [#pin-documentation-dependencies]

应用依赖特定的已安装指南、集成方案或 overlay 组合结果时，保留文档锁。从解析软件包的同一包目录生成锁文件。在 CI 中，从宿主的可信配置读取选择范围和允许的提供方，再验证已保存的锁。

```ts
import { captureDocumentationLock, verifyDocumentationLock } from "@docs-sdk-dev/linker/lock"

const selection = { packages: ["@acme/backup"] }
const captured = await captureDocumentationLock(process.cwd(), selection)
if (captured.status !== "locked") throw new Error(JSON.stringify(captured.gaps))
const review = await verifyDocumentationLock(process.cwd(), captured.lock, selection)
if (review.status !== "verified") throw new Error(JSON.stringify(review))
```

示例验证刚生成的锁。后续执行时，将 `captured.lock` 保存为 JSON，再把已审查的文件作为 `verifyDocumentationLock` 第二个参数。`stale` 返回发生变化的字段，`unresolved` 返回缺失或不兼容的输入。使用 overlay 时，在 `selection.overlays` 中传入重新组合生成的回执，使验证能够发现上游或引用内容的变化。
