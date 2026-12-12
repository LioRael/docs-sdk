# 将文档嵌入应用

当应用已经管理路由，或帮助面板要与宿主共用导航时，可使用 Framework。在 Solid 或 React 中，先编译发布物，再把清单和文本读取函数交给文档运行时。源内容发现和编译应在浏览器包之外完成。

```ts
import type { Manifest } from "@docs-sdk-dev/reader"
import { createDocsRuntime } from "@docs-sdk-dev/web/runtime"

export function embeddedHelp(manifest: Manifest, readText: (path: string) => Promise<string>) {
  return createDocsRuntime({ reader: { manifest, readText } })
}
```

将运行时传给 `DocsProvider`，再用 `DocsPage` 提供完整的阅读体验。也可以组合文档标题、正文和页内目录，或直接调用运行时的搜索功能。

应用需要连接宿主路由、访问控制或已验证的偏好存储时，使用 `@docs-sdk-dev/web/application` 的 `createDocs({ publication, host })`。服务端通过 `docs.forRequest(request)` 获取本次请求的授权视图。每次请求固定一个修订版本，处理完成后调用 `scope.dispose()` 释放资源。

`runtime.resolvePage({ identity, context })` 可以直接从清单获得标题、上下文和能力信息。需要正文时再调用 `page.read()`，也可以用 `page.read(section)` 仅读取一节。对不在授权视图中的文档，解析返回 `not-found`。

## 在 Solid 服务端渲染文档

在 Solid 应用的服务端渲染帮助文章时，由应用的请求处理器把 URL 映射到文档标识。发布物没有匹配文章时返回 404，否则将指南嵌入宿主布局并返回 HTML。文档变更时重新构建发布物。用 `curl` 请求文章路由，在响应正文中查找指南中的一句话。

[嵌入式 Solid 示例](https://github.com/LioRael/docs-sdk/tree/main/examples/embedded-solid)的服务端入口在 `src/server.tsx`。`renderHelp` 将发布清单、文本读取函数和请求的文档标识交给 Solid 的 `renderToStream`。

用 `curl` 请求文章路由，在响应正文中查找指南中的一句话。

## 绑定指南中的阅读选择

阅读偏好可以切换当前页内的说明。在 `docs.config.ts` 中把选择声明为阅读偏好。该维度会发布同名的上下文键，`Tabs` 可以读取并更新它。

```ts title="docs.config.ts"
import { defineConfig } from "@docs-sdk-dev/site/config"

export default defineConfig({
  dimensions: {
    runtime: { kind: "preference", values: ["node", "browser"], default: "node" },
  },
})
```

```mdx
<Tabs context="runtime">
<Tab value="node">

Resolve the installed package from the consuming application.

</Tab>
<Tab value="browser">

Read the publication from its deployed URL.

</Tab>
</Tabs>
```

需要选择不同的文档版本时用版本维度。要绑定到已有的上下文键，在该偏好上设置 `contextKey`。共享值不属于阅读偏好时，在 `site.context` 中声明可写的键，并通过[上下文 API](https://docs-sdk.dev/zh-CN/reference/api/core-context/)授予相关组件访问权限。

## 添加交互

保持正文和代码在静态 HTML 和 Markdown 中可读。岛组件会在声明的位置挂载交互示例。为自定义内容提供可移植投影，使 CLI 读者在岛组件无法运行时也能得到说明。在 `defineTheme` 中组合区域可以调整整站布局，也可以通过单个渲染器定制指定的内容类型。接下来可[构建自定义文档布局](https://docs-sdk.dev/zh-CN/framework/custom-layout/)。

### 将声明的上下文值传给生成内容

两个面板共享同一个可写的运行时键。读者可以在本地切换面板。本例的 Markdown 包含默认的 Node 面板。要分享所选面板，请[绑定阅读偏好并发布条件内容](https://docs-sdk.dev/zh-CN/sdk/context/#select-content-with-a-reading-preference)。

```ts
import { value } from "@docs-sdk-dev/core"
import { defineDocument } from "@docs-sdk-dev/core/authoring"
import { content } from "@docs-sdk-dev/core/content"
import { defineContextKey } from "@docs-sdk-dev/core/context"

const runtime = defineContextKey({
  id: "runtime",
  values: ["node", "browser"],
  default: "node",
  writable: true,
})

export default {
  site: {
    context: { keys: [runtime], grants: { Tabs: { read: ["runtime"], write: ["runtime"] } } },
  },
  pages: [
    defineDocument({
      id: "read-help",
      scope: "views",
      file: "docs.config.ts",
      title: "Read the help article",
      parts: [
        content.tabs({
          bind: value.bind(value.context(runtime)),
          items: ({ context }) =>
            context.options(runtime).map((choice) => ({
              value: choice,
              label: choice,
              content: content.paragraph(
                choice === "node"
                  ? "Read from an installed package."
                  : "Fetch the published bytes.",
              ),
            })),
        }),
      ],
    }),
  ],
}
```

分支内容由发布者求值。把写权限授给实际修改该键的组件即可。同一个选择可以绑定到多个位置。

### 挂载小型岛组件

例如，在保留期限指南中，让读者按自己的天数估算存储占用。下面的实时示例会一直显示七天的估算值，直到读者打开计算器。

For seven daily backups, allocate 56 GB.

在浏览器模块旁声明计算逻辑，并将声明加入项目现有的组件列表。

```ts
import { defineComponent } from "@docs-sdk-dev/core"

export default defineComponent({
  name: "StorageEstimate",
  props: { dailyGB: { type: "number", required: true } },
  markdown: ({ props }) => `For seven daily backups, allocate ${7 * props.dailyGB} GB.`,
  web: "content/examples/_components/storage-estimate.tsx",
  preload: "intent",
  activation: "interaction",
})
```

将交互控件放在 `content/examples/_components/storage-estimate.tsx`。

```tsx
import { createSignal } from "solid-js"

export default function StorageEstimate(props: { dailyGB: number }) {
  const [days, setDays] = createSignal(7)
  return (
    <label>
      Days to retain{" "}
      <input
        type="number"
        min="1"
        value={days()}
        onInput={(event) => setDays(Math.max(1, event.currentTarget.valueAsNumber || 1))}
      />{" "}
      <output>{days() * props.dailyGB} GB</output>
    </label>
  )
}
```

在 MDX 页面写入 `<StorageEstimate dailyGB={8} />`。构建后禁用 JavaScript 检查，七天的估算仍应显示「56 GB」。重新启用 JavaScript，打开计算器并将天数改为三天，控件应显示「24 GB」。

### 调度岛组件资源

岛组件先发布可移植内容。**预加载**为浏览器提供已发布 JS 和 CSS 的资源提示。**准备**阶段在激活路径需要时导入模块。**激活**则挂载实例，或为兼容的服务端预览执行水合。上面的示例在指针、键盘或触摸表现出交互意图时下载，打开时执行。

| `preload`       | 浏览器何时收到资源提示                                        |
| --------------- | -------------------------------------------------- |
| `auto`          | 随激活策略而定。可见型在接近视口时预热，空闲型在空闲时预热，交互型或手动型则在检测到交互意图时预热。 |
| `eager`         | 在宿主最早能提供已发布资源时开始。                                  |
| `near-viewport` | 在到达可见激活阈值前开始监听。                                    |
| `idle`          | 在浏览器支持时使用空闲时段。                                     |
| `intent`        | 指针进入、获得焦点或触摸时开始。                                   |
| `none`          | 仅在正常激活路径上加载。                                       |

可在 `defineComponent`、`defineExample` 或单个示例变体上设置 `preload`。分组策略提供变体的默认值。先用 `auto`。对实测确有收益的小型首屏交互，可使用 `eager`。静态组件和从未激活的组件仍提供可移植输出。浏览器检测到省流量或慢速连接时，可以跳过推测性加载，正常激活仍然可用。

在自定义宿主或适配器中，通过 `@docs-sdk-dev/web/islands` 的 `createIslandLoader(adapter, load, { resources })` 传入按顺序排列的完整静态依赖。请提供发布修订版，以及每项资源在浏览器中使用的最终 URL、类型和大小估算。按路由或上下文，从授权视图中解析资源。未发布依赖图的加载器仍可正常激活。受信任的宿主可调用 `mountContentIslands` 返回的控件上的 `prepare(wrapper)`，显式执行模块但暂不挂载。用 `onPreload` 和 `onState` 观察调度、准备和激活。对于按内容寻址的资源，请使用一致的 CORS 和缓存响应头。动态分支与沙盒内部资源继续由原有的激活边界管理。
