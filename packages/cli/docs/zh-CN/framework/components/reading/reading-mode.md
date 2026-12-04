# Reading Mode

## 交互预览

Quick mode shows a summary. Detailed mode also shows which artifacts are published.

把阅读模式从 **quick** 改为 **detailed**，在当前文档中查看更多发布说明。

## 用法和源码

```tsx
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"

export function ModeControl(props: { behavior: ReturnType<typeof createReadingPreferences> }) {
  return <Reading.Mode behavior={props.behavior} label="Reading mode" />
}
```

## 部件结构

`Reading.Mode` 是绑定到 `mode` 键的 `Reading.Preference`。它接收偏好行为和标签，也可提供占位符及显示标签。

## 状态、样式和可访问性

在宿主策略中声明可用模式和默认值。`allowed` 可限制可选值，宿主的 `change` 和 `subscribe` 将其接入文档上下文。当前模式应有足够的可见说明，可以独立理解。

## 渲染与投影

模式控制阅读偏好。发布可移植投影时携带默认或已选的上下文值。

## API 参考

[`@docs-sdk-dev/solid/reading`](../../../reference/api/solid-reading.md)

[阅读偏好行为](../../behaviors/reading.md#createreadingpreferences)。
