---
description: "声明上下文键、隔离预览状态，并通过显式授权选择文档版本或资源变体。"
---

# 绑定上下文并选择维度

版本维度用于选择已发布的内容，例如语言或软件版本。阅读偏好用于修改同一体验里的选择，比如在代码示例中切换框架。上下文为模板、变体和交互绑定提供值。可发布的字符串选项如果也要用作维度，应显式声明。

先按[绑定 Tabs 示例](#bound-runtime-tabs)声明 `runtime` 并授予权限。带 `node` 和 `bun` 子选项的 `<Tabs context="runtime">` 就可以读取并更新选择。结构化内容可用 `content.tabs({ bind: runtime, items })`。绑定选项卡后，每份 Markdown 只包含构建该版本时选中的面板。仅在浏览器中切换不会改写静态文件。要分享所选任务，请将文档偏好绑定到该键，并在[内容条件](#select-content-with-a-reading-preference)中使用它。Site 会为每个选项发布对应的 Markdown，参见[快速开始](/zh-CN/get-started/quick-start/)。

要在控件之间共享偏好并在下次访问恢复，查看[持久化上下文与维度选择](/zh-CN/sdk/persistence/)。

对于有限的阅读选项，在项目、范围或文档的 Dimension 声明中定义值域。要绑定已有的 Context 能力，请设置 `kind: "preference"` 和 `contextKey: "runtime"`。绑定的 Dimension 提供可选值和默认值。

## 将 Node/Bun Tabs 绑定到同一个阅读偏好 [#bound-runtime-tabs]

将下面的 Context 声明保存为 `content/contexts/runtime.context.ts`，给 Tabs 授权读取和更新同一个键。

```ts title="runtime.context.ts"
import { defineContext, defineContextKey } from "@docs-sdk-dev/core/context"

export const runtime = defineContextKey({
  id: "runtime",
  values: ["node", "bun"],
  default: "node",
  writable: true,
})

export default defineContext({
  keys: [runtime],
  grants: { Tabs: { read: [runtime.id], write: [runtime.id] } },
})
```

每个 Tab 的 `value` 对应允许值，显示名可选用 `title`；不要给 Tab 写 `label`。

```mdx title="content/pages/runtime.mdx"
<Tabs context="runtime">
<Tab value="node" title="Node.js">

用 Node.js 运行此示例。

</Tab>
<Tab value="bun" title="Bun">

用 Bun 运行此示例。

</Tab>
</Tabs>
```

在 Site 配置中，把偏好 Dimension 绑定到同一个键，并保持允许值和默认值一致。浏览器切换只更新阅读偏好，不会改写发布好的静态 Markdown。

```ts title="bound-tabs/docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: {
    runtime: {
      kind: "preference",
      contextKey: "runtime",
      values: ["node", "bun"],
      default: "node",
    },
  },
})
```

## 按条件激活维度并解析选项 [#activate-dimensions-and-resolve-their-choices]

在定义维度时声明依赖。例如，部署手册只对支持的运行时提供相应渲染模式。

```ts title="docs.config.ts"
import { all, any, defineDimensions, match, not } from "@docs-sdk-dev/core"

const dimensions = defineDimensions({
  product: { kind: "preference", values: ["manual", "support"], default: "manual" },
  runtime: {
    kind: "preference",
    values: ["node", "bun", "edge"],
    when: { product: "manual" },
    persistence: "local",
  },
  rendering: {
    kind: "preference",
    values: ["static", { id: "streaming", when: { runtime: ["node", "bun"] } }],
    when: all({ product: "manual" }, not({ runtime: "edge" })),
    defaults: [{ when: { runtime: "bun" }, value: "streaming" }],
    default: "static",
  },
})

const showDeployment = any(
  match({ product: "support" }),
  match({ product: "manual", rendering: "streaming" }),
)

export { dimensions, showDeployment }
```

同一个匹配对象的字段必须同时满足，数组中的任一值匹配即可。匹配字符串或数组需要有效值，`null` 匹配缺失的值。当 runtime 缺失时，`not({ runtime: "edge" })` 为真。如果必须存在 runtime，就同时加上正向条件。`all()` 为真，`any()` 为假。表达式作为 JSON 数据随发布物传递。

有效的 URL 或其他显式选择优先于有效的持久化选择。`defaults` 按声明顺序使用第一个条件成立且可用的选项。接下来尝试 `default`，阅读偏好再回退到第一个可用值。失活或没有可用值的维度都不向有效 Context 提供值，也不会覆盖原有的选择。参阅[偏好恢复机制](/zh-CN/sdk/persistence/)。

### 声明文档局部依赖 [#declare-a-document-local-dependency]

在文档 frontmatter 或生成条目中使用 `dimensionDefinitions`。同一文档内的局部维度可以建立无环依赖，目录定义也能使用继承的维度。项目维度只能依赖其他项目维度。

```yaml
dimensionDefinitions:
  language:
    kind: preference
    values: [typescript, javascript]
    default: typescript
    when:
      runtime: [node, bun]
  diagnostics:
    kind: preference
    values: [brief, verbose]
    when:
      language: typescript
```

导航可使用 `nav.link("Deployment", "/deploy/", { when: showDeployment })`。构建时的布局选择器继续决定链接目标的发布版本。Extension 在 `dimensions` 中使用同样的 `when` 与 `defaults` 字段。项目汇总所有声明后校验引用。

条件用于内容相关性和阅读状态。私有内容和产物应由 [Access](/zh-CN/site/access/) 授权交付。

## 用阅读偏好选择内容 [#select-content-with-a-reading-preference]

声明维度及可选值。通用说明放在变体组外，随选择切换的正文、源码或资源放进局部变体组。

```mdx
<ContextContent>
<When runtime="node">

用 Node.js 打开本地发布物文件。

</When>
<When runtime="bun">

用 Bun 打开本地发布物文件。

</When>
</ContextContent>
```

同一属性中的值用空格分开，任一值匹配即可。不同维度的条件需要全部匹配。无属性的 `<When>` 为当前组提供显式后备内容。既无匹配分支也无后备时，该组不输出内容。多个选项共用的标题放在组外，以保留稳定锚点。

所选内容参与 HTML、Markdown、目录和检索。整篇指南只适用于某个选项时，在 frontmatter 写入 `availability: { runtime: bun }`，并沿用文档的逻辑 ID 与路由。已注册的示例也可以在 `when` 条件里使用同一维度，使执行模块和展示的源码一起解析。

## 隔离预览 [#isolate-a-preview]

预览需要独立的值时，将 store 限定在自己的作用域。消费者必须看到固定的框架时，锁定该键。桥接层只公开这个消费者获准读取或写入的键。多个值需要同时修改时，批量执行。预览卸载时清理该作用域。

```ts title="preview.ts"
import { createContextStore } from "@docs-sdk-dev/core/context"
import { runtime } from "./runtime.context.js"

const root = createContextStore([runtime])
const preview = root.scope({ values: { runtime: "bun" } })
const tabs = preview.bridge({ read: [runtime.id], write: [runtime.id] })
tabs.set(runtime, "node")
preview.dispose()
```

从声明的依赖计算值时，使用 `defineDerivedContext`。读取未声明的键或依赖可能会失败。写入锁定键、无授权的键或声明范围外的值时，也可能失败。批量修改失败时保留原来的值。

## 解析请求的版本 [#resolve-the-requested-edition]

需要单独发布文档时，按[多语言和多版本流程](/zh-CN/site/editions/)操作。只有版本需要追踪来源的维度才配置派生策略。每个维度推导来源时，保留其他维度的上下文。读取时检查解析结果，并应用发布物的回退策略。切换阅读偏好后若文档仍然提供原章节，应保留深层链接及片段。

## 从导航派生阅读偏好 [#derive-reading-choices-from-navigation]

可用现有 Navigation View 中的稳定节点 ID 作为阅读偏好值。对于[自动发现的产品视图](/zh-CN/site/navigation/)，可从角色为 `product` 的分组派生产品偏好。

```ts
import { fromNavigation } from "@docs-sdk-dev/core"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: {
    product: {
      kind: "preference",
      values: fromNavigation("products", { role: "product" }),
      default: "products/cloud",
      persistence: "local",
      url: false,
    },
  },
})
```

为匹配的分组及其祖先设置稳定 ID。可选值及顺序由导航视图决定。依赖维度或其他上下文条件的分组不能提供可选值。构建阶段会解析并校验值，然后把结果写入发布物。失效的本地偏好值会回退到当前默认值。启用访问控制时，每次请求只提供当前读者可见的节点对应的选项。

派生维度通过资源类型、资源 ID 和该类型的选择条件引用资源。导航适配器在构建时读取声明的分组 ID，再核对发布视图。接入其他资源类型时，也需要提供这两步，并能按请求权限投影可用资源。Reader 接收已解析的字符串选项。
