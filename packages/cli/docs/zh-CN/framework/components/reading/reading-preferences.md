# Reading Preferences

## 交互预览

Quick mode shows a summary. Detailed mode also shows which artifacts are published.

## 用法和源码

```tsx
import { Reading, createReadingPreferences } from "@docs-sdk-dev/solid/reading"

export function Preference(props: { behavior: ReturnType<typeof createReadingPreferences> }) {
  return <Reading.Preference name="framework" label="Example framework" behavior={props.behavior} />
}
```

## 部件结构

`Reading.Preference` 接受 `behavior`、`name`、`label`，以及可选的 `placeholder` 和 `optionLabel(value)`。可以通过多个控件公开同一宿主行为里的不同具名偏好。

## 状态、样式和可访问性

原生 Select 显示获准的选项和当前值。可用性由声明的值和宿主权限共同决定。宿主即使没有变更处理器，也可以报告当前选择。

## 渲染与投影

示例使用阅读模式，框架或包管理器偏好遵循相同的行为契约。

## API 参考

[`@docs-sdk-dev/solid/reading`](../../../reference/api/solid-reading.md)

。
