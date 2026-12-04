---
translatedFrom: "fbdbf509aee1a9f701236ba88eb1ce6c6fdb17f0aa979e9a2b37b32401ee0fac"
description: "捕获示例源码、调度变体资源，并检查示例实际携带的证据。"
---

# 生成并验证示例资源

将希望读者运行的任务定义为 `defineExample`，也可以用 `@docs-sdk-dev/core/sources` 的 `examples` 和 `discover` 发现已有示例。为预览提供文本投影，浏览器运行时不可用时也能理解操作。相关变体可以用 `groupExamples` 归组，并通过已声明的上下文选择。

## 附带原始源码 [#carry-the-original-source]

对于捕获的文本，使用 `source.file`。项目自有模块使用 `source.module`。随包分发的交互入口使用 `source.packageModule` 加其已导出的子路径。将浏览器入口和示例声明分开，宿主就能在激活示例前展示捕获的源码。

## 规划派生过程 [#plan-a-derivation]

用 `@docs-sdk-dev/core/resources` 的 `defineDerivation` 指定编写输入、目标上下文和有序转换步骤。每一步声明资源类型、输入输出选择器、实现版本与额外读取的文件。发布前，可通过有版本的校验步骤检查目标结果。

`createResourceResolver(project).explain(request)` 报告计划使用的来源、选中变体、步骤版本和依赖。`createResourceRuntime` 可将复核过的计划生成产物。输入修订版改变时重新制定计划，在执行前处理不兼容、不可用和歧义请求。用 `resourceProvider(project)` 将选中的目标和出处交给发布物。

## 独立构建各变体 [#build-variants-independently]

构建配置定义如何将一组源输入转换为浏览器入口和配套产物。需要为某个变体使用自己的编译器、运行时模块或样式时，可使用独立配置。变体条件留在上下文，发布配置留在生产端。宿主选择适用资源，再加载完整依赖。参阅 [App Router 构建配置示例](https://github.com/LioRael/docs-sdk/tree/main/examples/next)和[岛组件资源调度](/zh-CN/framework/rendering/#schedule-island-resources)。

运行时准备就绪前，静态标记可以承载预览内容。预加载负责提前取资源，准备阶段解析激活所需的内容，激活再挂载示例。验证未操作文章时，交互触发的代码不会运行。授权资源只能通过允许的请求路径获取。

## 解读验证证据 [#interpret-verification-evidence]

使用文档所述的相同包入口、语言和选项编译示例。示例可附带自己的验证回执。核对回执记录的结果及源修订版。预览成功只能说明该预览渲染正常，其他框架的片段要单独做类型检查。焦点、交互和水合需要在实际生产宿主及对应浏览器流程中验证。

## 解析 Source 引用的文件与媒体 [#resolve-files-and-media]

在生产端从 `@docs-sdk-dev/node/assets` 导入 `createAssetResolver`。通过 Source 上下文发现本地输入，并将其中的 `read` 传给解析器。解析器也接受 Source 宿主授权的具名外部快照、带实现版本的生成式输入，以及来自显式授权 HTTPS 源的资源。

```ts
import { createAssetResolver } from "@docs-sdk-dev/node/assets"
import type { SourceContext } from "@docs-sdk-dev/core/authoring"

export async function resolveCover(context: SourceContext) {

  const resolver = createAssetResolver({ read: context.read })
  return resolver.resolve(
    {
      id: "operations-cover",
      kind: "file",
      path: "assets/operations.png",
      mediaType: "image/png",
    },
    { signal: context.signal },
  )
}
```

资源路径包含内容哈希。元数据记录来源、输入与输出摘要、字节大小、媒体类型及转换版本。将资源放入已有的 Source 或 Provider 输出，发布流程便能记录依赖并应用访问策略。用资源的 `access` 声明访问限制，经服务端交付受保护的字节。私有源文件应存放在 `public/` 之外。

默认关闭远程获取。通过 `remoteOrigins` 显式授权准确的 HTTPS 源。Node 传输会检查 DNS 地址、固定连接到公网地址、拒绝重定向，且请求不携带凭据。解析器限制下载体积和耗时，并检查媒体类型与文件签名。上游提供预期摘要时，可用 `sha256` 固定输入版本。可选的 `cacheBytes` 有界缓存可复用校验过的远程输入及带版本的转换结果。受信任的生产端可以加入调整尺寸或转换格式的适配器。

Notion 生产端在 `assetOrigins` 授权后，用同一解析器获取签名附件。快照保存附件字节和稳定路径。私有附件也可以通过 `assetProxy` 提供需鉴权的服务端 URL。
