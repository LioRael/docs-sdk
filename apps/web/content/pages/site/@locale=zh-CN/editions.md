---
description: "配置文档国际化（i18n）与多版本发布，为每种语言和发行版本提供独立的规范地址。"
---

# 发布多语言和多版本文档

做本地化时，为每种语言建立独立目录，同一份文档的各个译本共用一个文档标识。以下两个文件都属于 `cli/install`，但有各自的语言上下文和规范地址。

```text
content/pages/cli/install.md
content/pages/cli/@language=zh-CN/install.md
```

第一个文件使用默认语言。若第二个文件命名为 `installer.md`，可在其 frontmatter 中设置 `id: install` 来保留共同的标识。如果安装步骤还随软件版本变化，可以嵌套一层 `@version=v2` 目录。

```ts
import { defineDimensions } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: defineDimensions({
    language: {
      role: "locale",
      values: ["en", "zh-CN"],
      default: "en",
      derivation: { from: "en" },
    },
  }),
})
```

这项策略让简体中文版本依赖英文版本。文档的位置和标识就足以建立关系。如果只有一个栏目需要追踪来源，可以在 `scopes[scope].dimensions` 中声明策略，由该作用域中的文档继承。无需跟踪来源的维度可以直接发布独立编写的版本。

即使维度名为 `language`，`role: "locale"` 也会使语言切换、主题文案、搜索和规范地址的语言替代链接采用该维度。版本切换器链接到实际存在的组合。Site 设置文档的 HTML 语言。React 和 Next.js 的 `DocsPage` 为内容容器设置 `lang`，外围界面的语言由应用布局设置。

## 追踪框架、平台和产品版本 [#track-framework-platform-and-product-editions]

用同样的策略维护为不同运行时或产品改写的说明。例如，定义 `framework` 版本维度，设置 `values: ["solid", "react", "vue"]` 和 `derivation: { from: "solid" }`。React 版本依赖同一语言、发行版本及其他上下文下的 Solid 版本。当语言和框架都启用派生策略时，简体中文 React 版依赖英文 React 版及简体中文 Solid 版。一条关系只切换一个维度，可以分别审阅两个来源。

仅需切换同一页面中的安装命令或代码示例时，使用[阅读偏好](/zh-CN/framework/rendering/)。需要独立的说明、路由或审核流程时，再发布完整的文档版本。

## 按阅读条件筛选文档 [#limit-a-document-to-reading-conditions]

在 frontmatter 中用 `when` 为一篇文档指定适用的阅读选项。下面的文档适用于 React 和 Next 读者。

```yaml
when:
  framework: react
  integration: next
```

目录的 `_meta.json` 可以用 `defaults.when` 设置共同条件。子目录、页面和生成记录可继续添加条件，发布器会要求继承的条件全部成立。`[any, …]` 表示任选其一，`[all, …]` 要求全部成立，`[not, …]` 对单个条件取反。匹配值 `null` 表示该阅读选项在当前上下文中缺席。

页面保留稳定的标识和 URL。遇到不适用的直链时，请求时宿主会报告文档不可用，Reader、导航和检索会应用当前阅读条件。需要限制访问时，请使用[访问规则](/zh-CN/site/access/)。

## 选择其他来源 [#select-a-different-source]

页面依赖另一篇指南时，引用其语义文档标识。来源在一个或多个维度上不同时，可以加上对应的上下文。

```yaml
derivedFrom:
  - document: sdk/quickstart
    context:
      framework: solid
  - reference/platform-requirements
```

一个引用可以写为字符串或对象。这份列表覆盖当前版本由维度策略推导的来源。独立维护的版本可以设置 `derivedFrom: false`。移动文件或更改路由时，保留文档标识即可继续定位相同的版本和审核记录。

在 TypeScript 中，也可使用 `@docs-sdk-dev/reader` 的 `doc("sdk/quickstart")` 作为来源。部分上下文会覆盖目标版本中相应的值，其他值仍可用于解析来源。

## 审阅并确认派生内容 [#核对译文]

1. 用 `docs derivations --context '{"language":"zh-CN"}' --json` 检查一组版本。可用 `--document`、`--scope`、`--dimension`、`--status` 或 `--source` 筛选。重复传入 `--document` 可将指定的多篇文档放入同一次审核。按来源筛选时，报告也包含下游依赖。在已有基准发布物时，用 `docs impact` 查看发生变化的事实和章节。
2. 根据报告中的来源和目标位置编辑派生内容。补建缺失页面，初次复核未追踪页面，并根据来源的变更更新过期页面。如果编辑的版本本身又是其他版本的来源，先复核它。对于生成页面，用 `docs explain` 定位负责生成它的输入。
3. 运行 `docs check`，预览受影响的路由。将相同的文档和上下文筛选条件传给 `docs derivations plan`，用 `--json` 获取机器可读的计划。通过 `--source-review` 传入第一次报告的 `sourceReview`，确保所检查的来源保持一致。复核计划所列的来源和目标。
4. 复核完成后，把计划返回的 `review` 值直接传给 `docs derivations confirm <review>`。计划没有待处理记录时，无需确认。输入有变化时，重新生成并复核计划。将生成的 `docs.derivations.json` 与相关内容改动一并提交。

常规来源关系有四种状态。来源或目标不存在时是 `missing`（具体缺失端点见记录的 `missing` 字段），目标尚无此来源的确认记录时是 `untracked`，来源当前修订与上次确认的修订不同时是 `stale`，相同时是 `current`。多来源目标应逐项审阅。独立维护的版本不作为追踪目标。

默认的 `track: "revision"` 跟踪标题、描述、自定义元数据和可移植内容，包括生成的章节。只需跟踪来源正文时可以选用 `track: "authored"`，例如迁移原有的正文级翻译审核记录。确认文件按精确来源和目标变体记录最近审核的修订值、修订域与指纹版本。无法用原始快照核验的历史审核会标为 `unverifiable`。确认复核后由 SDK 更新。构建、开发预览、检查和报告都读取当前记录。

通过[字段覆盖](/zh-CN/framework/generation/)翻译的生成版本由该覆盖文件记录审阅，无需确认。构建会将每个带 `from` 的覆盖字段与生成的来源文本比对，来源字符串变化时以 `DOCS_OVERLAY_STALE` 报错。版本展示的每个来源文本字段都有这样的覆盖字段时为 `current`，否则为 `untracked`。记录的 `overlay` 指出覆盖文件，并在 `pending` 中列出待补字段。请为每个字段补充 `from` 和 `value`。审阅计划不包含这些记录，因此 `docs.derivations.json` 只记录手写版本。TypeScript、CLI 和 OpenAPI 参考均以这种方式追踪翻译版本。

用 `docs derivations --require-current` 配置严格的 CI 门禁，并以 `--context` 限定必须同步发布的版本。通过[契约配置](/zh-CN/sdk/contracts/)中的 `derivation-current` 调整对现有未追踪或过期文档的检查。[CLI 参考](/zh-CN/reference/cli/)介绍带类型的操作及 SDK 集成。
