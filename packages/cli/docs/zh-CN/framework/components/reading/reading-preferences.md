# Reading Preferences

## 交互预览

Comfortable is the default. Choose Compact to update the host. The host disables Wide.

选择 **compact**，查看宿主报告的阅读密度。策略声明了 **wide**，当前宿主将它禁用。

## 用法和源码

```tsx
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"

export function Preference(props: { behavior: ReturnType<typeof createReadingPreferences> }) {
  return <Reading.Preference name="density" label="Reading density" behavior={props.behavior} />
}
```

## 部件结构

`Reading.Preference` 接受 `behavior`、`name`、`label`，以及可选的 `placeholder` 和 `optionLabel(value)`。可以通过多个控件公开同一宿主行为里的不同具名偏好。

## 状态、样式和可访问性

HTML 选择框列出策略声明的选项，并禁用宿主 `allowed` 回调拒绝的值。宿主省略 `change` 回调时，控件仍显示当前值，同时禁用选择。宿主没有设置值时使用策略的默认值。宿主提供策略不支持的值时，控件显示占位文字。

## 渲染与投影

阅读偏好在当前指南内生效。若选择会导航到另一个版本，请使用[维度选择器](../navigation/dimension-picker.md)。要在刷新后恢复阅读偏好，请连接宿主的[持久化运行时](../../../sdk/persistence.md)。

## API 参考

[`@docs-sdk-dev/solid/reading`](../../../reference/api/solid-reading.md)
