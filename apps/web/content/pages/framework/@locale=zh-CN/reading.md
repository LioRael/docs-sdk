---
description: "用 Solid 或 React 组合语义目录、阅读偏好、进度和反馈。"
outline: reading
---

# 目录、阅读控件和反馈

用普通链接展示目录，再通过客户端绑定高亮当前位置并跟踪嵌套滚动容器。

已有成功的 `runtime.resolvePage(...)` 结果时，把它作为 `page` 属性传给 Solid 或 React 客户端的 `Document.Root`。正文、导航和目录会使用同一个版本和同一组有效阅读偏好。需要直接打开精确版本时，可以传入该版本的 `identity`。

## 选择目录视图 [#select-an-outline-view]

```ts
import { defineOutline, outlineTree, type Identity, type createReader } from "@docs-sdk-dev/reader"

export function documentationOutline(reader: ReturnType<typeof createReader>, identity: Identity) {
  const view = defineOutline({
    mode: "full",
    include: ["section", "heading", "api-endpoint"],
    depth: [2, 6],
  })
  return outlineTree(reader.outline(identity, view) ?? [])
}
```

完整视图包括所有语义条目。精简视图保留各节层级最浅的标题和主要语义条目。通过 `include`、`exclude` 和包含上下限的 `depth` 范围选择条目。每个保留条目会保留锚点，并移到最近的、仍保留的祖先节点下面。用 `groupBy: "kind"` 或 `groupBy: "section"` 标记分组，用 `sort: "title"` 排列同级条目。内存视图可以通过 `filter`、`group` 和 `compare` 回调应用自定义规则。`reader.read(identity, entry.section, entry.anchor)` 可读取关联的 Markdown。

## 为页面或目录设置目录视图 [#set-an-outline-for-a-page-or-folder]

要复用策略，将其保存为 `content/outlines/api-topics.outline.ts`。文件名决定策略名称。

```ts
import { defineOutline } from "@docs-sdk-dev/reader"

export default defineOutline({
  include: ["api-endpoint", "api-parameter", "api-response"],
  groupBy: "kind",
})
```

在页面 frontmatter 中设置 `outline: api-topics`，或在目录元数据中设置 `defaults.outline`。页面或更靠近页面的目录可以使用具名视图或内联选项覆盖策略。设为 `outline: null` 可恢复宿主默认值。项目也可以在 `site.outline` 中设置后备方案。接受名称的位置均可使用 `compact` 或 `full`。发布的具名视图使用可序列化选项，Reader 可以按名称选择，无需加载项目的可执行模块。

调用 `reader.outline(identity, "api-topics")` 可显式选择同一个具名策略。用 `docs explain /framework/reading` 查看本页选择了哪份定义，以及它来自哪里。

## 组合自定义目录 [#compose-a-custom-outline]

在绑定 Reader 的 `Document.Root` 内，用 `<Document.Outline />` 渲染当前页面的目录。传入 `view="full"` 或其他视图名称，可以用同一组锚点渲染第二个目录。绑定目录按选定视图渲染分组和嵌套列表。需要改动标记或自定义当前位置指示时，可组合基础部件。

<ContextContent>
<When framework="solid">

```tsx
import { For } from "solid-js"
import { Outline } from "@docs-sdk-dev/solid/outline"

export function DocumentOutline({
  entries,
}: {
  entries: readonly { anchor: string; text: string; level: number }[]
}) {
  return (
    <Outline.Root aria-label="On this page">
      <Outline.List>
        <For each={entries}>
          {(entry) => (
            <Outline.Item>
              <Outline.Label entry={entry} />
            </Outline.Item>
          )}
        </For>
      </Outline.List>
    </Outline.Root>
  )
}
```

</When>
<When framework="react next">

```tsx react
import { Outline } from "@docs-sdk-dev/react/outline"

export function DocumentOutline({
  entries,
}: {
  entries: readonly { anchor: string; text: string; level: number }[]
}) {
  return (
    <Outline.Root aria-label="On this page">
      <Outline.List>
        {entries.map((entry) => (
          <Outline.Item key={entry.anchor}>
            <Outline.Label entry={entry} />
          </Outline.Item>
        ))}
      </Outline.List>
    </Outline.Root>
  )
}
```

</When>
</ContextContent>

`@docs-sdk-dev/solid/outline` 提供同样的部件。`DocsPage` 和绑定运行时的 `Document.Root` 都会在文档区域接入目录跟踪。自定义宿主中，在容器上标记 `data-docs-page`，并在容器内放入 `<ScrollSpy />`。嵌套滚动面板可以标记 `data-docs-scroll-root` 或显式传入。组合自定义高亮指示时，React 使用 `useOutline`，Solid 使用 `createOutlineBinding`。每个区域独立跟踪自己的链接。若同一文档渲染两次，请为每个绑定 Reader 的 `Document.Root` 传入不同的 `anchorPrefix`。内置的 Outline、Content 和 Section 部件使用实例内的 DOM ID，而 Reader 和搜索继续使用原始锚点。对于 React 和 Next.js 的服务端部件，将同一个 `anchorPrefix` 和已解析的 `reader` 状态传给 `Document.Outline` 与 `Document.Content`。自定义渲染器可用 `@docs-sdk-dev/web/document` 的 `documentAnchorId` 生成与内置部件一致的 ID。

默认的可移植 Content 会将转义后的文本进行渲染，并按发布物偏移布置链接目标。自定义 Markdown 渲染器需要在文档中挂载已发布的标题 ID 和语义块 ID。确保页面中每个目标有不同的 DOM ID，让直达链接在禁用 JavaScript 时也能工作。

## 添加阅读控件 [#add-reading-controls]

`Reading.Progress` 测量最近的文档正文及其滚动面板。传入数值 `value` 可受控显示进度，传入 `null` 则显示不确定进度。`Reading.Mode` 使用 `mode` 阅读偏好，`Reading.Preference` 可接受另一项偏好的名称。宿主通过 `createReadingPreferences` 提供选项、当前值、允许的操作以及持久化方式。

Solid 和 React 的 `DocsPage`、`DocsEmbed`、`DocsPanel` 与 `DocsDialog` 会把当前文档的阅读控件传给主题。可在布局或插槽中调用 `dimensionControls("article.actions", "density")`。控件随阅读条件显示，未在当前范围声明的选项会省略。宿主可通过 `lockedContext` 锁定值。各文档实例的选择互相独立。

<ContextContent>
<When framework="solid">

```tsx
import { createReadingPreferences, Reading } from "@docs-sdk-dev/solid/reading"

export function ReadingControls({
  preferences,
}: {
  preferences: ReturnType<typeof createReadingPreferences>
}) {
  return (
    <>
      <Reading.Progress label="Reading progress" />
      <Reading.Mode behavior={preferences} label="Display mode" />
    </>
  )
}
```

</When>
<When framework="react next">

```tsx react
"use client"

import { createReadingPreferences, Reading } from "@docs-sdk-dev/react/reading"

export function ReadingControls({
  preferences,
}: {
  preferences: ReturnType<typeof createReadingPreferences>
}) {
  return (
    <>
      <Reading.Progress label="Reading progress" />
      <Reading.Mode behavior={preferences} label="Display mode" />
    </>
  )
}
```

</When>
</ContextContent>

## 通过宿主提交反馈 [#send-feedback-through-the-host]

为每个文档视图创建独立反馈状态。可使用 `@docs-sdk-dev/react/feedback` 或 `@docs-sdk-dev/solid/feedback` 的 `createFeedbackBehavior({ allowed, submit })`。将 `Feedback.Trigger` 和 `Feedback.Status` 放在 `Feedback.Root` 内。行为会在提交选择时检查宿主策略，并防止并行提交。状态区域接收 `idle`、`pending`、`sent` 或 `error`，供界面本地化。宿主负责提交端点的授权和存储。Next.js 中应在客户端组件内实例化此行为，并将私有凭据留在应用的服务端边界内。

## 从扩展提供语义锚点 [#contribute-semantic-anchors-from-an-extension]

扩展内容类型可用 `outline(data)` 回调返回一个或多个条目。将 `block` 设置为结构化块在可移植投影中的索引，索引从零开始。标题会保留编译器生成的锚点。非标题块可声明显式锚点和目录层级，默认是第 3 层。用包含命名空间的 `kind` 筛选不同贡献类型，并可指定较早的锚点作为父级。包作者可以通过 `defineExtension({ ..., outlines: [{ id: "field/evidence", include: ["field/measurement"] }] })` 导出可复用策略。启用包扩展后，本地元数据即可使用这些视图。

```ts
import { schema } from "@docs-sdk-dev/core"
import { content, defineContentType } from "@docs-sdk-dev/core/extensions"

export const measurement = defineContentType({
  id: "field/measurement",
  name: "measurement",
  kind: "block",
  version: 1,
  schema: schema.object({ label: schema.string() }),
  fallback: (data) => data.label,
  project: (data) => [content.paragraph(data.label), content.paragraph("Verified in the field.")],
  outline: (data) => [
    { block: 0, title: data.label, kind: "measurement", anchor: "measurement", level: 3 },
    { block: 1, title: "Verification", kind: "verification", anchor: "verification", level: 4 },
  ],
})
```

如果同一个类型可以多次使用，请在每份文档中分配唯一 ID。编译器会为渲染出来的后备内容分配锚点。用自定义渲染器包裹投影时保留 `renderDefault()`，让链接、Reader 摘录及搜索持续解析到同一段内容。

生成的 OpenAPI 参考会为参数行和响应行分配各自的语义锚点。已注册的 `Example` 或 `Playground` 可以声明 `outline` 标签，并可选地提供稳定的 `anchor`。例如，`<Playground ref="button-basic" outline="Try the button" anchor="try-button" />` 会链接到示例区域，并读取其可移植正文。
