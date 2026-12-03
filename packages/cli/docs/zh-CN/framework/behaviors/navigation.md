# 导航行为

导航使用已发布的视图和文档标识，目录使用该文档的标题或章节。分别限定各界面区域的作用域，让多个帮助面板可以使用同一篇源文章。

## createNavigationBehavior

从 `@docs-sdk-dev/web/navigation` 或 `@docs-sdk-dev/solid/navigation` 导入。传入 `PublishedNavigation`、文档键，以及可选的由路由器保留的导航位置 ID。快照提供 `current`、`breadcrumbs`、相邻页面、展开的分组 ID 和 `isActive(node)`。路由或保留的位置变化时，重新派生状态。

用 `visibleNavigationSiblings` 将很长的同级列表限制在当前页面附近。如果缩小范围会藏起外部链接或无法从其自身路由重新进入的替代导航位置，行为会保留完整列表。`createNavigationTreeModel` 将导航位置转换为 UI SDK 树条目。`activate` 可把普通导航交给宿主回调，并保留带修饰键的点击行为。

Code Block is the current page, and Tabs is the next page.

## createAnchorNavigationBehavior

从 `@docs-sdk-dev/web/anchor-navigation` 导入。传入文档 `surface`、可选的 `scrollRoot`、`target(anchor)` 或 `navigated(anchor)`。行为在自身范围内解析目标，找不到时跳过。`open(anchor, { smooth, focus })` 滚动所属区域，并可选择聚焦目标。它遵循减少动态效果的偏好以及滚动容器的边距和内边距。`openLocalFragment(hash)` 可让嵌套视口里的片段通过地址访问，唯一的普通顶层目标仍由浏览器原生导航处理。

```ts
import { createAnchorNavigationBehavior } from "@docs-sdk-dev/web/anchor-navigation"

export function jumpToManifest(article: HTMLElement, scrollRoot: HTMLElement) {
  return createAnchorNavigationBehavior({ surface: article, scrollRoot })
    .open("manifest", { focus: true })
}
```

对嵌入的副本，可用 `documentAnchorId(anchor, prefix)` 给 DOM ID 限定作用域。可移植的发布物标识应继续使用没有局部前缀的原始值。

## createHeadingBehavior

从 `@docs-sdk-dev/web/anchor-navigation` 或框架内容入口导入。传入锚点，以及返回当前页 `URL` 的 getter。`href` 是编码后的片段，`copy()` 会在执行时通过 getter 解析绝对地址。嵌入宿主可以传入写入器来替代 Clipboard API。返回的 `anchor` 保持稳定。

## createScrollSpyBehavior

从 `@docs-sdk-dev/web/scroll-spy` 导入。传入 `surface`、`links()` 和嵌套滚动需要的 `scrollRoot`。行为根据靠近视口顶部的界线追踪可见标题，在匹配的链接上设置 `aria-current="location"`。`current()` 返回当前锚点或 `undefined`。未启用自动观察时，布局变动后调用 `refresh()`。可用 `observeChanges` 观察相关 DOM 与可见性变化。锚点改变时触发 `onChange`，收集到的目标变化或重新检查可见性时触发 `onRefresh`。卸载时调用 `destroy()`，或传入取消信号。

## createOutlineBehavior

从 `@docs-sdk-dev/web/scroll-spy` 或任一框架的目录入口导入。在正文中添加带 `data-docs-page` 的标记，并把目录链接放在 `data-docs-toc` 下。绑定会解析有前缀的目标、观察当前标题，并揭示包含目标片段的正文。Solid 可用 `createOutlineBinding`，React 可用 `useOutline`，将当前位置绑定到框架状态。`mountDocumentOutline` 接受显式的区域和信号。静态输出应保留普通链接。

The outline link points to the Publication manifest heading.

## createDimensionBehavior

从 `@docs-sdk-dev/web/dimension` 或框架的维度选择入口导入，基于固定的清单构建。`state(page)`、`parts(page, text)` 和 `pickerChoices(page, dimension, text)` 提供视图模型。在运行时选择发生变化时，用 `subscribe` 和 `revision` 更新消费者。`select(page, name, value, navigate)` 会就地应用获准的阅读偏好，或把下一版本的路由交给宿主。缺失或不兼容的选项没有可用路由。

用 `contextDimensionChoices` 将显式限定作用域的控件绑定到 Context 控制器，或用纯函数 `createDimensionSelectModel` 的结果构建 UI SDK Select。模型会忽略空值和不可用输入。静态版本切换使用实际链接。

The selector switches the example between Solid and React.

## createOutlineBinding

从 `@docs-sdk-dev/solid/outline` 导入。传入标记 accessor，可选传入 `scrollRoot`、`onChange` 或 `navigated` 回调。返回的 accessor 读取当前锚点。事件由最近的文档区域管理，作用域变化或卸载时，Solid effect 会取消处理。

## useDimensionBehavior

在客户端组件中从 `@docs-sdk-dev/react/dimension-picker` 导入。传入清单，可为该修订版记忆一个 `createDimensionBehavior` 实例。将实例传给 `DocumentDimensionPicker`，即可渲染选项并通过宿主回调导航。
