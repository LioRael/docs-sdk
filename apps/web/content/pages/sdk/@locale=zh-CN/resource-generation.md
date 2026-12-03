---
translatedFrom: "bb5b71623615f6495d33674bb0778a9429c49ba4a310682e4ffd97b8290837ca"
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
