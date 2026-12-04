---
translatedFrom: "812892c117668e3839e07da9ce68c5e982a81323c032ae7ae0fc22a995d82edf"
description: "声明上下文键、隔离预览状态，并通过显式授权选择文档版本或资源变体。"
---

# 绑定上下文并选择维度

版本维度用于选择已发布的内容，例如语言或软件版本。阅读偏好用于修改同一体验里的选择，比如在代码示例中切换框架。上下文为模板、变体和交互绑定提供值。可发布的字符串选项如果也要用作维度，应显式声明。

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

将声明保存在 `content/contexts/runtime.context.ts`。带 `node` 和 `bun` 子选项的 `<Tabs context="runtime">` 就可以读取并更新选择。结构化内容可用 `content.tabs({ bind: runtime, items })`。Markdown 投影应保留两个选项各自的标签和说明。

要在控件之间共享偏好并在下次访问恢复，查看[持久化上下文与维度选择](/zh-CN/sdk/persistence/)。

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

需要独立发布的文件时，按[多语言和多版本流程](/zh-CN/site/editions/)操作。读取时检查解析结果，并应用发布物的回退策略。切换阅读偏好后若文档仍然提供原章节，应保留深层链接及片段。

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
