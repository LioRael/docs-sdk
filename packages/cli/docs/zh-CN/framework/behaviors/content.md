# 内容行为

## createCodeBlockStore

从 `@docs-sdk-dev/web/code-block` 导入。传入返回 `{ value, title?, language? }` 的 getter，可选传入写入器。初始状态展开且未选中任何行。`selectLine(number)` 验证从 1 开始的行号并展开代码块，`setCollapsed(boolean)` 保留当前选中项。`lines()` 读取并切分源码，`copy()` 原样写入。store 通过 `subscribe` 只发布状态变化。界面卸载时清理订阅。Solid 组件入口提供响应式折叠状态与行 getter，React 的 `createCodeBlockBehavior` 返回供组件订阅的 store。

The retention.ts example displays three lines. Show line 3, collapse the panel, or copy the unmodified text.

## copyPrimitive

UI SDK 渲染适配器可从 `@docs-sdk-dev/web/copy` 导入。Solid 和 React 还可使用 `CopyButton` 绑定。基础部件接收 `text`、成功和失败文案、`feedbackMs` 及可选的 `write(text)` 操作。根节点是一个按钮，带有 `copy()` 操作。状态从 `idle` 变成 `copied` 或 `failed`，然后重置。浏览器拒绝剪贴板访问时可通过失败状态观察。嵌入宿主代管剪贴板时使用共享写入器，并直接传入真实源码。

## createChoiceBehavior

从 `@docs-sdk-dev/web/choices` 导入。给定允许的值和提供当前选择、可用性的宿主回调，`selected()` 会返回当前获准的值。宿主没有当前值时，使用第一个可用值。显式当前值无效时返回 `null`。`select(value)` 拒绝未知或不可用的输入，并把有效选择传给宿主。

```ts
import { createChoiceBehavior } from "@docs-sdk-dev/web/choices"

export function viewChoice(read: () => string | undefined, write: (value: string) => void) {
  return createChoiceBehavior(["summary", "details"], {
    current: read,
    available: () => true,
    select: write,
  })
}
```

`createContentTabsModel` 为有标签的面板列表复用相同行为，并可用 `ChoiceSource` 订阅变化。空数据、空标签和重复值会被拒绝。`watchContentPanelAnchor` 在片段变化时定位并选择面板，等一帧后滚动到已可见的目标。传入的信号可取消监听器和排队的工作。Tabs、Accordion、File Tree、Media Zoom 和 Reference Preview 组件入口也分别导出自己的 UI SDK 控制器。把每个控制器接到对应的根节点，方法就会作用于当前实例。

Reader and Author select different documentation instructions. The status shows the selected value.

## createContextBridge

从 `@docs-sdk-dev/web/context-bridge` 导入。传入已发布的上下文契约、生命周期信号，以及宿主值或存储适配器，返回根 store 和 `bridge(name, placement?, lifetime?)` 函数。具名授权限制可读可写的键，导航位置作用域和锁定进一步收窄有效上下文，取消作用域会停止观察。`contextChoice(controller, key)` 绑定选择来源，`observeBoundCase` 会报告指定值何时全部匹配。宿主要在浏览器中保存上下文时，传入由 `createBrowserPersistence` 创建的项目级持久化运行时。

## createReferenceBehavior

从 `@docs-sdk-dev/web/reference` 或框架的内容入口导入。传入固定版本的 Reader，按需传入事实解析器。按标识解析文档或章节，按 ID 解析实体。结果包含 `kind`、`title`、可选的 `href` 和 `description`、`provenance` 以及惰性的 `preview()`。读取链接时不会加载正文，按需通过 `preview()` 读取所请求的章节。

宿主可以提供 `allowed(target, context)`、URL 策略和实体描述。查询前先检查权限，异步解析或预览完成后再检查一次。每次打开预览用单独的加载实例，关闭时丢弃过期结果。React 的 `useReferencePreview` Hook 接受会收到取消信号的加载器。

The excerpt comes from the published Code Block reader artifact.

## createContentTabsBehavior

从 Solid choices 或 React 客户端内容入口导入 UI SDK Tabs 控制器。以 `controller` 传给 `ContentTabs.Root`，从部件树之外调用 `setValue(value)` 可请求选中项。根节点采用和点击触发器相同的受控与取消策略。

## createAccordionBehavior

从 Solid choices 或 React 客户端内容入口导入。将 UI SDK Accordion 控制器传给 `Accordion.Root`，可以打开、关闭、切换或设置值。仅在启用 `multiple` 时调用 `openAll()`。已挂载的根节点决定请求的变化是否可用。

## createFileTreeBehavior

从 Solid interactive 或 React 客户端内容入口导入。将 UI SDK Tree 控制器传给 `FileTree.Root`。`reveal(value)` 会展开条目的祖先节点，并将焦点移到该条目。需要在分组挂载前找到折叠后代时，传入嵌套的 `items`。

## createMediaZoomBehavior

从 Solid interactive 或 React 客户端内容入口导入。把返回的 UI SDK Dialog 控制器传给 `MediaZoom.Root`，可在触发器之外打开或关闭预览。组合时保留可访问的对话框标题以及关闭后的焦点返回路径。

## createReferencePreviewBehavior

从 Solid interactive 或 React 客户端内容入口导入。把 UI SDK Popover 控制器传给 `ReferencePreview.Root`，可从部件外请求打开状态。另行接入可取消的加载器，或通过 `createReferenceBehavior` 接入 Reader 解析。

## createCodeBlockBehavior

在 Solid 使用 `@docs-sdk-dev/solid/content/code-block` 的 accessor，在 React 使用 `@docs-sdk-dev/react/content/client` 的共享 store。把返回的行为传给根节点。在 Solid 中读取 `collapsed()` 和 `selectedLine()`，在 React 中订阅快照。宿主代管剪贴板写入时请传入写入器。
