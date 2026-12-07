---
description: "根据已安装依赖解析文档，检查接入缺口并比较升级前后的锁定记录。"
---

# 用 Linker 解析已安装的文档

Linker 解析已安装文档模块声明的导入。从实际导入软件的目录运行。同一个仓库里的不同应用可能安装了同一依赖的不同版本。

```ts
import { discoverDocumentation } from "@docs-sdk-dev/reader/node"
import { resolveModuleImports } from "@docs-sdk-dev/linker"

export async function openBackupGuide(fromDirectory: string) {
  const publication = await discoverDocumentation(fromDirectory, "@acme/backup")
  if (publication.status !== "opened") return publication
  const linked = await resolveModuleImports(publication)
  if (linked.status !== "exact") return linked
  return publication.readExport("setup", { locale: "en" })
}
```

运行 `docs context --package @acme/backup --export setup --from apps/web`，可从使用方项目读取同一个具名导出。

## 发布文档接口 [#publish-an-interface]

通过[文档模块](/zh-CN/sdk/publication/)命名公开的页面、章节或事实导出。软件清单指向随包内嵌、配套包分发或远程托管的文档。导入可以约束包版本和具名导出。工作区挂载可为导入文档增加本地位置，同时保留源文档的发布标识并记录已选修订版。

将软件安装记录与发布物固定记录一同保留。读取远程数据时，授予明确的基准 URL 并验证已发布的产物清单。发现一个提供者本身不会授予远程读取权限。

## 比较升级前后 [#compare-an-upgrade]

调用 `@docs-sdk-dev/linker/upgrade` 的 `reviewDocumentationUpgrade`，显式提供升级前后的使用方目录、软件版本和产物清单摘要，以检查导出、事实变化及文档影响。适用时也提供请求上下文、迁移说明或示例导出。

即便请求的语言仍可用，被移除的其他版本也可能成为升级检查项。基准与候选安装应分别保留到复核完成。如果结果含版本冲突或导出缺失，请先核对这些问题，再更新本地固定记录。

## 固定文档依赖 [#pin-documentation-dependencies]

应用依赖特定的已安装发布物或 overlay 组合结果时，保留文档锁。从解析软件包的同一包目录生成锁文件。在 CI 中，从宿主的可信配置读取包选择范围，再验证已保存的锁。

```ts
import { captureDocumentationLock, verifyDocumentationLock } from "@docs-sdk-dev/linker/lock"

const selection = { packages: ["@acme/backup"] }
const captured = await captureDocumentationLock(process.cwd(), selection)
if (captured.status !== "locked") throw new Error(JSON.stringify(captured.gaps))
const review = await verifyDocumentationLock(process.cwd(), captured.lock, selection)
if (review.status !== "verified") throw new Error(JSON.stringify(review))
```

示例验证刚生成的锁。后续执行时，将 `captured.lock` 保存为 JSON，再把已审查的文件作为 `verifyDocumentationLock` 第二个参数。`stale` 返回发生变化的字段，`unresolved` 返回缺失或不兼容的输入。使用 overlay 时，在 `selection.overlays` 中传入重新组合生成的回执，使验证能够发现上游或引用内容的变化。
