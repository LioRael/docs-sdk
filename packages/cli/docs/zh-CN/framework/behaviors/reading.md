# 阅读行为

## createReadingPreferences

从 `@docs-sdk-dev/web/reading` 或框架阅读入口导入。提供由具名 `values` 和可选默认值组成的策略，并提供宿主的 `read()` 以及可选的 `change(name, value)`、`allowed(name, value)` 和 `subscribe(name, notify)`。`choices(name)` 列出策略允许的值，`current(name)` 读取宿主值或有效默认值。当显式值不受支持时返回 `undefined`。`available` 检查选项是否存在及能否写入。`select` 只在输入获准时调用宿主，并返回是否执行了调用。

Quick mode shows a summary. Detailed mode also shows which artifacts are published.

## createReadingProgressBehavior

传入正文内的标记，或显式提供 `article` 和 `viewport` getter。进度变化时，回调接收取整的百分比。短文到达可完整容纳它的视口时视为读完。观察器会在尺寸变化时更新，也能处理当前文章被替换的情况。元素和视口稳定时可直接使用 `observeReadingProgress`。文档会变化时，使用支持 `destroy()` 或生命周期信号的行为。

```ts
import { createReadingProgressBehavior } from "@docs-sdk-dev/web/reading"

export function bindProgress(article: HTMLElement, output: HTMLOutputElement) {
  const behavior = createReadingProgressBehavior(article, (value) => {
    output.value = value + "%"
  })
  return behavior.destroy
}
```

Scroll the sample article to measure reading progress from 0 to 100.

## createFeedbackBehavior

从 `@docs-sdk-dev/web/feedback` 或框架的反馈入口导入。宿主提供在实际操作时求值的 `allowed(value)` 和 `submit(value)`。值被拒绝或仍在提交中时，操作返回 `false`。调用宿主前状态为 `pending`，之后转为 `sent` 或 `error`。它拒绝重叠提交，出错后可重试。移除界面时调用 `subscribe` 返回的清理函数。如果宿主需要取消提交，应在传输层管理请求生命周期。

Helpful writes to the browser. Reject writes to display error and then retry.

## createAppearance

从 `@docs-sdk-dev/web/appearance` 导入。它返回使用 Docs SDK 存储键的 UI SDK 配色偏好，并加入 `select(value)` 和 `applyTo(root)`。选择跟随系统时移除 `data-docs-theme`，浅色和深色则在目标根节点设置该属性。保留 `applyTo` 返回的清理回调。该模块还导出启动脚本、值、标签和图标。在主题切换器挂载前就可以应用偏好。若首次绘制需要使用已保存的选择，请用启动脚本。

Choose System, Light or Dark and inspect the stored appearance preference.
